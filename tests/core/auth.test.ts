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

  it('requires OAuth client credentials before sending a request', async () => {
    vi.stubEnv('BNI_IDENTITY_CLIENT_ID', undefined);
    vi.stubEnv('BNI_IDENTITY_CLIENT_SECRET', undefined);
    const fetch = vi.fn<typeof globalThis.fetch>();
    await expect(new AuthManager({ fetch }).loginWithPassword(login)).rejects.toMatchObject({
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
});
