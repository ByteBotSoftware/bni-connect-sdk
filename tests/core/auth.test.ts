import { Buffer } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiTransport,
  AuthManager,
  BniAuthError,
  BniLegacySessionExpiredError,
  LegacyTransport,
  MemoryTokenStore,
} from '../../src/index.js';
import type { ClientCredentialsConfig, StoredSession } from '../../src/index.js';

const credentials: ClientCredentialsConfig = {
  identity: { clientId: 'fixture-identity-client', clientSecret: 'fixture-identity-secret' },
  visitor: { clientId: 'fixture-visitor-client', clientSecret: 'fixture-visitor-secret' },
  groups: { clientId: 'fixture-groups-client', clientSecret: 'fixture-groups-secret' },
};
const login = { username: 'fixture-user', password: 'fixture-password&=' };
const now = Date.parse('2030-01-01T00:00:00Z');

function exchangeResponse(label: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({
    content: {
      access_token: `fixture-access-${label}`,
      refresh_token: `fixture-refresh-${label}`,
      expires_in: 7199,
      ...extra,
    },
  });
}

function storedSession(label: string, expiresAt = new Date(now + 1000).toISOString()): StoredSession {
  return {
    accessToken: `fixture-access-${label}`,
    refreshToken: `fixture-refresh-${label}`,
    expiresIn: 7199,
    expiresAt,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('AuthManager', () => {
  it('uses the password login contract and shares the bridged cookie with the legacy transport', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const store = new MemoryTokenStore();
    const onSessionChange = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(exchangeResponse('login', { password: login.password, user_id: login.username }))
      .mockImplementationOnce(async () => {
        expect(await store.get()).toEqual(storedSession('login', new Date(now + (7199 - 120) * 1000).toISOString()));
        return new Response(null, {
          status: 302,
          headers: [
            ['Location', '/web/secure/home'],
            ['Set-Cookie', 'JSESSIONID=fixture-legacy-session; Path=/web; HttpOnly; Secure'],
          ],
        });
      })
      .mockResolvedValueOnce(Response.json({ available: true }));
    const options = { clientCredentials: credentials, tokenStore: store, fetch, onSessionChange };
    const auth = new AuthManager(options);
    const legacy = new LegacyTransport({ ...options, cookieJar: auth.cookieJar });

    const session = await auth.loginWithPassword(login);
    expect(session.expiresAt).toBe(new Date(now + (7199 - 120) * 1000).toISOString());
    expect(await store.get()).toStrictEqual(session);
    expect(JSON.stringify(await store.get())).not.toContain(login.password);
    expect(JSON.stringify(await store.get())).not.toContain(login.username);
    expect(onSessionChange).toHaveBeenCalledWith(session, 'identity');

    const [authUrl, authInit] = fetch.mock.calls[0]!;
    const authHeaders = new Headers(authInit?.headers);
    expect(String(authUrl)).toBe('https://api.bniconnectglobal.com/auth-api/authenticate');
    expect(authInit).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(authHeaders.get('Authorization')).toBe(
      `Basic ${Buffer.from('fixture-identity-client:fixture-identity-secret').toString('base64')}`,
    );
    expect(Object.fromEntries(authHeaders)).toMatchObject({
      concept: 'CONNECT',
      'content-type': 'application/json',
      'suppress-translations': 'y',
      'authorization-version': 'V2',
    });
    expect(JSON.parse(String(authInit?.body))).toEqual({
      client_id: 'fixture-identity-client',
      user_id: login.username,
      password: login.password,
    });

    const [bridgeUrl, bridgeInit] = fetch.mock.calls[1]!;
    const bridgeHeaders = new Headers(bridgeInit?.headers);
    expect(String(bridgeUrl)).toBe('https://www.bniconnectglobal.com/web/j_spring_security_jwt_check');
    expect(bridgeInit).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(bridgeHeaders.has('Authorization')).toBe(false);
    expect(bridgeHeaders.get('Cookie')).toBe('AUTH_INIT=Connect');
    expect(bridgeHeaders.get('Content-Type')).toBe('application/x-www-form-urlencoded;charset=UTF-8');
    expect(bridgeHeaders.get('Concept')).toBe('CONNECT');
    expect(Object.fromEntries(new URLSearchParams(String(bridgeInit?.body)))).toEqual({
      j_refresh: session.refreshToken,
      j_access: session.accessToken,
      j_expiry: '7199',
      j_username: login.username,
      j_password: login.password,
      j_login_page: 'https://www.bniconnectglobal.com/login/',
    });
    await expect(legacy.getJson('/web/secure/fixture')).resolves.toEqual({ available: true });
    expect(new Headers(fetch.mock.calls[2]?.[1]?.headers).get('Cookie')).toContain('JSESSIONID=fixture-legacy-session');
  });

  it('uses environment credentials and the corporate host and concept', async () => {
    vi.stubEnv('BNI_IDENTITY_CLIENT_ID', 'fixture-env-client');
    vi.stubEnv('BNI_IDENTITY_CLIENT_SECRET', 'fixture-env-secret');
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(exchangeResponse('corporate'))
      .mockResolvedValueOnce(new Response(null, {
        headers: { 'Set-Cookie': 'JSESSIONID=fixture-corporate-cookie; Path=/web; Secure; HttpOnly' },
      }));
    await new AuthManager({ concept: 'CORPORATE', fetch }).loginWithPassword(login);

    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)).client_id).toBe('fixture-env-client');
    expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get('Concept')).toBe('CORPORATE');
    expect(String(fetch.mock.calls[1]?.[0])).toBe('https://cc.bniconnectglobal.com/web/j_spring_security_jwt_check');
  });

  it('rejects a login redirect from the legacy bridge and retains the saved modern session', async () => {
    const store = new MemoryTokenStore();
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(exchangeResponse('login'))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: '/login/' } }));
    const auth = new AuthManager({ clientCredentials: credentials, tokenStore: store, fetch });
    await expect(auth.loginWithPassword(login)).rejects.toBeInstanceOf(BniLegacySessionExpiredError);
    expect(auth.cookieJar.getCookieHeader()).toBe('');
    expect(await store.get()).toMatchObject({ accessToken: 'fixture-access-login' });
  });

  it.each(['invalidcredentials', 'blockedaccount', 'toomanyattempts'])('maps AUTH_ERROR %s', async code => {
    const apiError = { errorCode: 'AUTH_ERROR', message: `app.error.auth.${code}` };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ error: { apiErrors: [apiError] } }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ error: { apiErrors: apiError } }));
    const auth = new AuthManager({ clientCredentials: credentials, fetch });
    await expect(auth.loginWithPassword(login)).rejects.toMatchObject({ name: 'BniAuthError', code });
    await expect(auth.loginWithPassword(login)).rejects.toMatchObject({ name: 'BniAuthError', code });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('requires OAuth client credentials before sending a request when auto-discovery is disabled', async () => {
    vi.stubEnv('BNI_IDENTITY_CLIENT_ID', undefined);
    vi.stubEnv('BNI_IDENTITY_CLIENT_SECRET', undefined);
    const fetch = vi.fn<typeof globalThis.fetch>();
    await expect(new AuthManager({ fetch, autoDiscoverClientCredentials: false }).loginWithPassword(login)).rejects.toMatchObject({
      name: 'BniAuthError',
      code: 'missing_client_credentials',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('exchanges master tokens into portal-specific sessions using each portal wire shape', async () => {
    const store = new MemoryTokenStore();
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(exchangeResponse('visitor'))
      .mockResolvedValueOnce(exchangeResponse('groups'));
    const auth = new AuthManager({ clientCredentials: credentials, tokenStore: store, fetch });

    const visitor = await auth.authenticateWithMasterToken('fixture-master-visitor', 'visitor');
    const groups = await auth.authenticateWithMasterToken('fixture-master-groups', 'groups');
    expect(await store.get('visitor')).toEqual(visitor);
    expect(await store.get('groups')).toEqual(groups);
    expect(await store.get()).toBeUndefined();
    const [visitorUrl, visitorInit] = fetch.mock.calls[0]!;
    const [groupsUrl, groupsInit] = fetch.mock.calls[1]!;
    expect(String(visitorUrl)).toBe('https://api.bniconnectglobal.com/auth-api/authenticate-token');
    expect(String(groupsUrl)).toBe(String(visitorUrl));
    expect(JSON.parse(String(visitorInit?.body))).toEqual({ masterToken: 'fixture-master-visitor' });
    expect(JSON.parse(String(groupsInit?.body))).toEqual({ masterToken: 'fixture-master-groups', variant: 'connect' });
    const visitorHeaders = new Headers(visitorInit?.headers);
    expect(visitorHeaders.get('Authorization')).toBe(
      `Basic ${Buffer.from('fixture-visitor-client:fixture-visitor-secret').toString('base64')}`,
    );
    expect(visitorHeaders.has('authorization-version')).toBe(false);
  });

  it('refreshes proactively at the skewed expiry and shares the rotation with concurrent callers', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    const store = new MemoryTokenStore();
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(exchangeResponse('initial'))
      .mockResolvedValueOnce(exchangeResponse('rotated'))
      .mockResolvedValueOnce(exchangeResponse('rotated-again'));
    const auth = new AuthManager({ clientCredentials: credentials, tokenStore: store, fetch });
    const initial = await auth.loginWithPassword({ ...login, bridgeLegacySession: false });

    clock.mockReturnValue(Date.parse(initial.expiresAt) - 1);
    await expect(auth.getValidAccessToken()).resolves.toBe(initial.accessToken);
    expect(fetch).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(Date.parse(initial.expiresAt));
    await expect(Promise.all([auth.getValidAccessToken(), auth.getValidAccessToken(), auth.getValidAccessToken()]))
      .resolves.toEqual(Array.from({ length: 3 }, () => 'fixture-access-rotated'));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[1]?.[0])).toContain('/auth-api/refresh-token');
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body))).toEqual({ value: initial.refreshToken });
    expect(await store.get()).toMatchObject({ refreshToken: 'fixture-refresh-rotated' });

    const first = auth.refresh();
    expect(auth.refresh()).toBe(first);
    await expect(first).resolves.toMatchObject({ refreshToken: 'fixture-refresh-rotated-again' });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(fetch.mock.calls[2]?.[1]?.body))).toEqual({ value: 'fixture-refresh-rotated' });
  });

  it('clears only the failing portal when refresh is rejected', async () => {
    const store = new MemoryTokenStore();
    await store.set(storedSession('identity'));
    await store.set(storedSession('visitor'), 'visitor');
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 401 }));
    const auth = new AuthManager({ clientCredentials: credentials, tokenStore: store, fetch });

    await expect(auth.refresh('visitor')).rejects.toMatchObject({ code: 'session_expired', portal: 'visitor' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await store.get('visitor')).toBeUndefined();
    expect(await store.get()).toEqual(storedSession('identity'));
  });

  it('hard-clears a rejected Bearer session without retrying or affecting other portals', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const store = new MemoryTokenStore();
    await store.set(storedSession('identity'));
    await store.set(storedSession('visitor'), 'visitor');
    const onSessionChange = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 401 }));
    const api = new ApiTransport({ tokenStore: store, fetch, onSessionChange });

    await expect(api.get('/fixture', { portal: 'visitor' })).rejects.toBeInstanceOf(BniAuthError);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await store.get('visitor')).toBeUndefined();
    expect(await store.get()).toEqual(storedSession('identity'));
    expect(onSessionChange).toHaveBeenCalledWith(undefined, 'visitor');
  });

  it('clears local state after an in-flight refresh and attempts both legacy logout endpoints', async () => {
    const store = new MemoryTokenStore();
    await store.set(storedSession('identity'));
    await store.set(storedSession('visitor'), 'visitor');
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(exchangeResponse('rotated'))
      .mockRejectedValueOnce(new Error('fixture connectivity failure'))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const auth = new AuthManager({ clientCredentials: credentials, tokenStore: store, fetch });
    auth.cookieJar.setCookie('JSESSIONID', 'fixture-legacy-session');

    const refreshing = auth.refresh();
    const loggingOut = auth.logout();
    await refreshing;
    await loggingOut;
    expect(fetch.mock.calls.slice(1).map(([url]) => new URL(String(url)).pathname)).toEqual([
      '/web/logout', '/web/j_spring_security_logout',
    ]);
    expect(await store.get()).toBeUndefined();
    expect(await store.get('visitor')).toBeUndefined();
    expect(auth.cookieJar.getCookieHeader()).toBe('');
  });

  describe('portal credential auto-discovery', () => {
    const connectBasic = Buffer.from('fixture-connect-id:fixture-connect-secret', 'utf8').toString('base64');
    const corporateBasic = Buffer.from('fixture-corp-id:fixture-corp-secret', 'utf8').toString('base64');
    const identityHtml = '<!doctype html><html><body><script src="runtime.123.js"></script><script src="main.fixture123.js" type="module"></script></body></html>';
    const identityBundle = `const h={Authorization:"Basic "+(isCorp?"${corporateBasic}":"${connectBasic}")};`;

    it.each([
      {
        concept: 'CONNECT' as const,
        expectedOrigin: 'https://www.bniconnectglobal.com',
        expectedClientId: 'fixture-connect-id',
        expectedBasic: connectBasic,
      },
      {
        concept: 'CORPORATE' as const,
        expectedOrigin: 'https://cc.bniconnectglobal.com',
        expectedClientId: 'fixture-corp-id',
        expectedBasic: corporateBasic,
      },
    ])('auto-discovers identity credentials for $concept and never persists them in the token store', async ({
      concept,
      expectedOrigin,
      expectedClientId,
      expectedBasic,
    }) => {
      vi.stubEnv('BNI_IDENTITY_CLIENT_ID', undefined);
      vi.stubEnv('BNI_IDENTITY_CLIENT_SECRET', undefined);
      const store = new MemoryTokenStore();
      const fetch = vi.fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(new Response(identityHtml, { status: 200 }))
        .mockResolvedValueOnce(new Response(identityBundle, { status: 200 }))
        .mockResolvedValueOnce(exchangeResponse('discovered'));

      const auth = new AuthManager({ concept, tokenStore: store, fetch });
      const session = await auth.loginWithPassword({ ...login, bridgeLegacySession: false });

      expect(session.accessToken).toBe('fixture-access-discovered');
      expect(String(fetch.mock.calls[0]?.[0])).toBe(`${expectedOrigin}/login/`);
      expect(String(fetch.mock.calls[1]?.[0])).toBe(`${expectedOrigin}/login/main.fixture123.js`);
      const [authUrl, authInit] = fetch.mock.calls[2]!;
      expect(String(authUrl)).toBe('https://api.bniconnectglobal.com/auth-api/authenticate');
      expect(new Headers(authInit?.headers).get('Authorization')).toBe(`Basic ${expectedBasic}`);
      expect(JSON.parse(String(authInit?.body)).client_id).toBe(expectedClientId);

      const saved = JSON.stringify(await store.get('identity'));
      expect(saved).not.toContain('fixture-connect-secret');
      expect(saved).not.toContain('fixture-corp-secret');
      expect(saved).not.toContain(expectedClientId);
    });

    it.each([
      { portal: 'visitor' as const, concept: 'CONNECT' as const, path: '/web/visitors/', clientId: 'VISITOR_PORTAL', secret: 'fixture-vis-sec-1' },
      { portal: 'groups' as const, concept: 'CONNECT' as const, path: '/web/groups/', clientId: 'GROUPS_PORTAL', secret: 'fixture-grp-sec-2' },
      { portal: 'connections' as const, concept: 'CONNECT' as const, path: '/web/connections/', clientId: 'CONNECTION_PORTAL', secret: 'fixture-con-sec-3' },
      { portal: 'testimonials' as const, concept: 'CONNECT' as const, path: '/web/testimonials/', clientId: 'TESTIMONIAL_PORTAL', secret: 'fixture-tst-sec-4' },
      { portal: 'visitor' as const, concept: 'CORPORATE' as const, path: '/web/visitors/', clientId: 'CC_VISITOR_PORTAL', secret: 'fixture-ccv-sec-5' },
      { portal: 'groups' as const, concept: 'CORPORATE' as const, path: '/web/groups/', clientId: 'CC_GROUPS_PORTAL', secret: 'fixture-ccg-sec-6' },
      { portal: 'connections' as const, concept: 'CORPORATE' as const, path: '/web/connections/', clientId: 'CC_CONNECTION_PORTAL', secret: 'fixture-ccc-sec-7' },
      { portal: 'testimonials' as const, concept: 'CORPORATE' as const, path: '/web/testimonials/', clientId: 'CC_TESTIMONIAL_PORTAL', secret: 'fixture-cct-sec-8' },
    ])('auto-discovers $portal credentials for $concept', async ({ portal, concept, path, clientId, secret }) => {
      vi.stubEnv(`BNI_${portal.toUpperCase()}_CLIENT_ID`, undefined);
      vi.stubEnv(`BNI_${portal.toUpperCase()}_CLIENT_SECRET`, undefined);
      const origin = concept === 'CORPORATE' ? 'https://cc.bniconnectglobal.com' : 'https://www.bniconnectglobal.com';
      const fetch = vi.fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(new Response(`<html><script src="main.${portal}.js"></script></html>`, { status: 200 }))
        .mockResolvedValueOnce(new Response(`const cfg={clientId:"${clientId}",clientSecret:"${secret}"};`, { status: 200 }))
        .mockResolvedValueOnce(exchangeResponse(portal));

      const auth = new AuthManager({ concept, fetch });
      await auth.authenticateWithMasterToken('fixture-master', portal);

      expect(String(fetch.mock.calls[0]?.[0])).toBe(`${origin}${path}`);
      expect(String(fetch.mock.calls[1]?.[0])).toBe(`${origin}${path}main.${portal}.js`);
      const expectedBasic = Buffer.from(`${clientId}:${secret}`, 'utf8').toString('base64');
      expect(new Headers(fetch.mock.calls[2]?.[1]?.headers).get('Authorization')).toBe(`Basic ${expectedBasic}`);
    });

    it('caches discovered credentials and deduplicates concurrent discovery calls', async () => {
      vi.stubEnv('BNI_VISITOR_CLIENT_ID', undefined);
      vi.stubEnv('BNI_VISITOR_CLIENT_SECRET', undefined);

      let releaseHtml!: (res: Response) => void;
      const htmlPromise = new Promise<Response>(resolve => { releaseHtml = resolve; });
      const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (input) => {
        const url = String(input);
        if (url === 'https://www.bniconnectglobal.com/web/visitors/') return htmlPromise;
        if (url === 'https://www.bniconnectglobal.com/web/visitors/main.cached.js') {
          return new Response('const cfg={id:"VISITOR_PORTAL",sec:"fixture-cached-secret"};', { status: 200 });
        }
        if (url === 'https://api.bniconnectglobal.com/auth-api/authenticate-token') {
          return exchangeResponse('visitor');
        }
        if (url === 'https://api.bniconnectglobal.com/auth-api/refresh-token') {
          return exchangeResponse('visitor-refreshed');
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const auth = new AuthManager({ fetch });
      const first = auth.authenticateWithMasterToken('fixture-master-1', 'visitor');
      const second = auth.authenticateWithMasterToken('fixture-master-2', 'visitor');

      releaseHtml(new Response('<script src="main.cached.js"></script>', { status: 200 }));
      await Promise.all([first, second]);

      // Subsequent refresh should reuse the cached credentials without any additional SPA fetches.
      await auth.refresh('visitor');

      const htmlCalls = fetch.mock.calls.filter(([u]) => String(u) === 'https://www.bniconnectglobal.com/web/visitors/');
      const jsCalls = fetch.mock.calls.filter(([u]) => String(u) === 'https://www.bniconnectglobal.com/web/visitors/main.cached.js');
      expect(htmlCalls).toHaveLength(1);
      expect(jsCalls).toHaveLength(1);
    });

    it.each([
      {
        label: 'non-200 HTML response',
        setup: (fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>) => {
          fetch.mockResolvedValueOnce(new Response('nope', { status: 503 }));
        },
      },
      {
        label: 'missing main script tag',
        setup: (fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>) => {
          fetch.mockResolvedValueOnce(new Response('<html><script src="polyfills.abc.js"></script></html>', { status: 200 }));
        },
      },
      {
        label: 'non-200 JS bundle response',
        setup: (fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>) => {
          fetch
            .mockResolvedValueOnce(new Response(identityHtml, { status: 200 }))
            .mockResolvedValueOnce(new Response('missing', { status: 404 }));
        },
      },
      {
        label: 'regex miss in JS bundle',
        setup: (fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>) => {
          fetch
            .mockResolvedValueOnce(new Response(identityHtml, { status: 200 }))
            .mockResolvedValueOnce(new Response('console.log("fixture-unrelated-bundle");', { status: 200 }));
        },
      },
      {
        label: 'network failure',
        setup: (fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>) => {
          fetch.mockRejectedValueOnce(new Error('fixture network failure'));
        },
      },
    ])('falls back to missing_client_credentials on $label without leaking secrets', async ({ setup }) => {
      vi.stubEnv('BNI_IDENTITY_CLIENT_ID', undefined);
      vi.stubEnv('BNI_IDENTITY_CLIENT_SECRET', undefined);
      const fetch = vi.fn<typeof globalThis.fetch>();
      setup(fetch);

      const auth = new AuthManager({ fetch });
      const err = await auth.loginWithPassword(login).catch(e => e);
      expect(err).toBeInstanceOf(BniAuthError);
      expect(err).toMatchObject({ code: 'missing_client_credentials', portal: 'identity' });
      expect(String(err.message)).not.toContain('fixture-');
    });
  });

  describe('startKeepalive', () => {
    it('validates intervalMs and throws RangeError for non-positive or non-finite values', () => {
      const auth = new AuthManager({ clientCredentials: credentials });
      expect(() => auth.startKeepalive({ intervalMs: 0 })).toThrow(RangeError);
      expect(() => auth.startKeepalive({ intervalMs: -1000 })).toThrow(RangeError);
      expect(() => auth.startKeepalive({ intervalMs: Number.NaN })).toThrow(RangeError);
      expect(() => auth.startKeepalive({ intervalMs: Number.POSITIVE_INFINITY })).toThrow(RangeError);
    });

    it('periodically refreshes the portal, routes errors to onError, and stops cleanly', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(now);
      const store = new MemoryTokenStore();
      await store.set(storedSession('initial'), 'identity');

      const fetch = vi.fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(exchangeResponse('tick-1'))
        .mockResolvedValueOnce(new Response(null, { status: 401 }));
      const auth = new AuthManager({ clientCredentials: credentials, tokenStore: store, fetch });
      const onError = vi.fn();

      const handle = auth.startKeepalive({ onError });

      // Default interval is 2 hours.
      await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000 - 1);
      expect(fetch).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await store.get('identity')).toMatchObject({ accessToken: 'fixture-access-tick-1' });
      expect(onError).not.toHaveBeenCalled();

      // Second tick returns 401 -> routed to onError without unhandled rejection.
      await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(BniAuthError);
      expect(onError.mock.calls[0]?.[0]).toMatchObject({ code: 'session_expired', portal: 'identity' });

      // stop() is idempotent and prevents further ticks.
      handle.stop();
      handle.stop();
      await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(onError).toHaveBeenCalledTimes(1);
    });

    it('supports custom portal and intervalMs', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(now);
      const store = new MemoryTokenStore();
      await store.set(storedSession('visitor-initial'), 'visitor');

      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(exchangeResponse('visitor-tick'));
      const auth = new AuthManager({ clientCredentials: credentials, tokenStore: store, fetch });

      const handle = auth.startKeepalive({ portal: 'visitor', intervalMs: 60_000 });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await store.get('visitor')).toMatchObject({ accessToken: 'fixture-access-visitor-tick' });
      handle.stop();
    });
  });
});
