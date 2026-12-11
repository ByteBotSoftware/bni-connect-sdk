import { describe, expect, it, vi } from 'vitest';
import {
  ApiTransport,
  BniError,
  BniHttpError,
  BniLegacySessionExpiredError,
  BniWriteNotAllowedError,
  CookieJar,
  LegacyTransport,
  MemoryTokenStore,
} from '../../src/index.js';

describe('ApiTransport', () => {
  it('injects the selected portal Bearer and sends caller headers and query parameters', async () => {
    const store = new MemoryTokenStore();
    await store.set({
      accessToken: 'fixture-groups-access',
      refreshToken: 'fixture-groups-refresh',
      expiresIn: 7199,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }, 'groups');
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ content: { available: true } }));
    const api = new ApiTransport({ tokenStore: store, apiBaseUrl: 'https://api.example.test', fetch });

    await expect(api.get<{ content: { available: boolean } }>('/fixture?existing=yes', {
      portal: 'groups',
      query: { label: ['fixture one', 'fixture two'], enabled: false, omit: undefined },
      headers: { 'validate-member-status': 'true', authorization: 'Bearer fixture-ignored' },
    })).resolves.toEqual({ content: { available: true } });
    const [input, init] = fetch.mock.calls[0]!;
    const url = new URL(String(input));
    expect(url.origin).toBe('https://api.example.test');
    expect(url.searchParams.getAll('label')).toEqual(['fixture one', 'fixture two']);
    expect(url.searchParams.get('existing')).toBe('yes');
    expect(url.searchParams.get('enabled')).toBe('false');
    expect(url.searchParams.has('omit')).toBe(false);
    expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
      authorization: 'Bearer fixture-groups-access',
      'content-type': 'application/json',
      'validate-member-status': 'true',
    });
  });

  it('supports public calls and caller-supplied headers when excludeAuth is set', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ public: true }))
      .mockResolvedValueOnce(Response.json({ public: true }));
    const api = new ApiTransport({ fetch });
    await api.get('/fixture', { excludeAuth: true });
    await api.get('/fixture', { excludeAuth: true, headers: { Authorization: 'Basic fixture' } });
    expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
    expect(new Headers(fetch.mock.calls[1]?.[1]?.headers).get('Authorization')).toBe('Basic fixture');
  });

  it('maps 428 to a duplicate slip error and only hints at bypass for one2one', async () => {
    const path = '/member-api/slips/one2one';
    const body = { error: { apiErrors: [{ errorCode: 'DUPLICATE', message: 'fixture-duplicate' }] } };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json(body, { status: 428 }))
      .mockResolvedValueOnce(Response.json(body, { status: 428 }));
    const api = new ApiTransport({ fetch, allowWrites: true });

    await expect(api.put(path, { excludeAuth: true, body: { comment: 'fixture' } })).rejects.toMatchObject({
      name: 'BniDuplicateSlipError',
      status: 428,
      method: 'PUT',
      url: `https://api.bniconnectglobal.com${path}`,
      body,
      apiErrors: body.error.apiErrors,
      bypassHint: true,
    });
    await expect(api.put('/member-api/slips/fixture', { excludeAuth: true })).rejects.toMatchObject({
      name: 'BniDuplicateSlipError', bypassHint: false,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({ comment: 'fixture' });
  });

  it('returns structured details for non-auth HTTP errors', async () => {
    const body = { error: { apiErrors: { errorCode: 'FIXTURE_ERROR', message: 'fixture error' } } };
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(body, { status: 400 }));
    const api = new ApiTransport({ fetch });
    await expect(api.get('/fixture', { excludeAuth: true })).rejects.toEqual(
      new BniHttpError(400, 'https://api.bniconnectglobal.com/fixture', 'GET', body),
    );
  });

  it('blocks writes before refreshing or fetching, and supports read-only POST requests', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ result: [] }));
    const api = new ApiTransport({ fetch });

    await expect(api.post('/fixture')).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(api.put('/fixture')).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(api.delete('/fixture')).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(api.get('/fixture', { isWrite: true })).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();

    await expect(api.post('/fixture', {
      isWrite: false, excludeAuth: true, body: { filter: 'fixture' },
    })).resolves.toEqual({ result: [] });
  });

  it('rejects another origin before retrieving a token or sending headers', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const api = new ApiTransport({ fetch });
    await expect(api.get('https://unrelated.example.test/fixture')).rejects.toBeInstanceOf(BniError);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('LegacyTransport', () => {
  it('absorbs cookies and sends them on the next AJAX request within their scope', async () => {
    const cookies = new Headers();
    cookies.append('Set-Cookie', 'JSESSIONID=fixture-session; Path=/web; Secure; HttpOnly');
    cookies.append('Set-Cookie', 'regionId=fixture-region; Path=/web/secure; Secure');
    cookies.append('Set-Cookie', 'chapterId=fixture-chapter; Path=/web; Secure');
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ loaded: true }, { headers: cookies }))
      .mockResolvedValueOnce(Response.json({ loaded: true }));
    const legacy = new LegacyTransport({ fetch });

    await legacy.getJson('/web/secure/fixture');
    await legacy.getJson('/web/secure/other', { query: { _: 42 } });
    const [input, init] = fetch.mock.calls[1]!;
    expect(new URL(String(input)).searchParams.get('_')).toBe('42');
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.has('_')).toBe(true);
    const headers = new Headers(init?.headers);
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(headers.get('Cookie')).toBe('regionId=fixture-region; JSESSIONID=fixture-session; chapterId=fixture-chapter');
    expect(init?.redirect).toBe('manual');

    const jar = CookieJar.deserialize(legacy.cookieJar.serialize());
    expect(jar.getCookieHeader('https://www.bniconnectglobal.com/web/secure/fixture')).toBe(headers.get('Cookie'));
    expect(jar.getCookieHeader('https://www.bniconnectglobal.com/web/securely')).not.toContain('regionId');
    expect(jar.getCookieHeader('http://www.bniconnectglobal.com/web/secure/fixture')).toBe('');
    expect(jar.getCookieHeader('https://unrelated.example.test/web/secure/fixture')).toBe('');
    jar.setFromSetCookieHeaders(['JSESSIONID=; Path=/web; Max-Age=0']);
    expect(jar.getCookieHeader()).toBe('chapterId=fixture-chapter');
  });

  it('ignores Set-Cookie from a response in flight when the cookie jar was cleared', async () => {
    let respond!: (response: Response) => void;
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(
      () => new Promise(resolve => { respond = resolve; }),
    );
    const legacy = new LegacyTransport({ fetch });

    const request = legacy.getJson('/web/secure/fixture');
    legacy.cookieJar.clear();
    respond(Response.json({}, { headers: { 'Set-Cookie': 'JSESSIONID=fixture-previous; Path=/web; Secure' } }));
    await request;
    expect(legacy.cookieJar.getCookieHeader()).toBe('');
  });

  it.each([
    { status: 200, headers: new Headers({ 'Session-Timeout': '' }) },
    { status: 401 },
    { status: 302, headers: new Headers({ Location: '/login?message=fixture' }) },
    { status: 302, headers: new Headers({ Location: 'https://www.bniconnectglobal.com/web/open/login?fixture=1' }) },
  ] satisfies ResponseInit[])('detects session expiry for %j', async init => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, init));
    const legacy = new LegacyTransport({ fetch });

    legacy.cookieJar.setCookie('JSESSIONID', 'fixture-expired');
    await expect(legacy.getJson('/web/secure/fixture')).rejects.toBeInstanceOf(BniLegacySessionExpiredError);
    expect(legacy.cookieJar.getCookieHeader()).toBe('');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('guards form writes and sends URL-encoded bodies for JSON and HTML responses', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(new Response('<p>fixture</p>'));
    const readOnly = new LegacyTransport({ fetch });
    const path = '/web/secure/fixture';
    const form = { search: 'red & blue', page: 0, include: false, omit: null };
    await expect(readOnly.postFormJson(path, form)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(readOnly.postFormHtml(path, form)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();

    await expect(readOnly.postFormJson(path, form, { isWrite: false })).resolves.toEqual({ result: true });
    const [, init] = fetch.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/x-www-form-urlencoded;charset=UTF-8');
    expect(String(init?.body)).toBe('search=red+%26+blue&page=0&include=false');
    await expect(new LegacyTransport({ fetch, allowWrites: true }).postFormHtml(path, form))
      .resolves.toBe('<p>fixture</p>');
  });

  it('returns binary bytes without trying to decode an XLS export', async () => {
    const bytes = new Uint8Array([0xD0, 0xCF, 0x00, 0xFF]);
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(bytes));
    const legacy = new LegacyTransport({ fetch });
    expect(new Uint8Array(await legacy.getBinary('/web/secure/fixture.xls'))).toEqual(bytes);
  });

  it('requires the expected keepalive HTML and recognizes login redirects', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response('<meta http-equiv="refresh" content="0;url=/web/">'))
      .mockResolvedValueOnce(new Response('<html>fixture</html>'))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: '/login/' } }));
    const legacy = new LegacyTransport({ fetch });

    await expect(legacy.keepalive()).resolves.toBeUndefined();
    expect(String(fetch.mock.calls[0]?.[0])).toBe('https://www.bniconnectglobal.com/web/secure/keepalive.jsp');
    await expect(legacy.keepalive()).rejects.toThrow('Unexpected response');
    await expect(legacy.keepalive()).rejects.toBeInstanceOf(BniLegacySessionExpiredError);
  });
});
