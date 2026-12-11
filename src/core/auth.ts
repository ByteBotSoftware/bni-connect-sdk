import { Buffer } from 'node:buffer';
import { z } from 'zod';
import { CookieJar } from './cookie-jar.js';
import { BNI_PORTALS, resolveConfig, resolveConfiguredCredentials } from './config.js';
import type { BniClientOptions, BniPortal, ClientCredentials } from './config.js';
import { BniAuthError, BniLegacySessionExpiredError, BniSchemaValidationError, readApiErrors } from './errors.js';
import type { BniAuthErrorCode } from './errors.js';
import { OperationQueue } from './operation-queue.js';
import { discardBody, endpoint, isLegacySessionExpired, readBody } from './request.js';
import { MemoryTokenStore } from './token-store.js';
import type { StoredSession, TokenStore } from './token-store.js';
import { validateWithSchema } from './validation.js';

export interface PasswordLoginOptions {
  username: string;
  password: string;
  bridgeLegacySession?: boolean;
}

export interface SessionKeepaliveOptions {
  portal?: BniPortal;
  intervalMs?: number;
  onError?: (error: unknown) => void;
}

export interface SessionKeepaliveHandle {
  stop: () => void;
}

const DEFAULT_KEEPALIVE_INTERVAL_MS = 2 * 60 * 60 * 1000;
const MAIN_SCRIPT_PATTERN = /<script\b[^>]*\bsrc=["']([^"']*main\.[^"']+\.js)["']/i;
const IDENTITY_BASIC_AUTH_PATTERN =
  /Authorization:"Basic "\+\([^?]+\?"([A-Za-z0-9+/=]+)":"([A-Za-z0-9+/=]+)"\)/;

interface SecondaryPortalDiscoverySpec {
  pagePath: string;
  connectClientId: string;
  corporateClientId: string;
}

const SECONDARY_PORTAL_DISCOVERY: Record<Exclude<BniPortal, 'identity'>, SecondaryPortalDiscoverySpec> = {
  visitor: {
    pagePath: '/web/visitors/',
    connectClientId: 'VISITOR_PORTAL',
    corporateClientId: 'CC_VISITOR_PORTAL',
  },
  groups: {
    pagePath: '/web/groups/',
    connectClientId: 'GROUPS_PORTAL',
    corporateClientId: 'CC_GROUPS_PORTAL',
  },
  connections: {
    pagePath: '/web/connections/',
    connectClientId: 'CONNECTION_PORTAL',
    corporateClientId: 'CC_CONNECTION_PORTAL',
  },
  testimonials: {
    pagePath: '/web/testimonials/',
    connectClientId: 'TESTIMONIAL_PORTAL',
    corporateClientId: 'CC_TESTIMONIAL_PORTAL',
  },
};

const sessionEnvelope = z.object({
  content: z.object({
    access_token: z.string().min(1),
    refresh_token: z.string().min(1),
    expires_in: z.number().positive(),
  }),
});

function authErrorCode(body: unknown, fallback: BniAuthErrorCode): BniAuthErrorCode {
  const error = readApiErrors(body)[0];
  if (error?.errorCode === 'AUTH_ERROR') {
    const code = error.message?.split('.').at(-1);
    switch (code) {
      case 'invalidcredentials':
      case 'blockedaccount':
      case 'toomanyattempts':
      case 'session_expired':
      case 'missing_client_credentials':
        return code;
    }
  }
  return fallback;
}

function readSession(body: unknown, portal: BniPortal, fallback: BniAuthErrorCode): StoredSession {
  const content = typeof body === 'object' && body !== null && 'content' in body ? body.content : undefined;
  if (typeof content !== 'object' || content === null) {
    throw new BniAuthError(authErrorCode(body, fallback), portal);
  }
  const {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: expiresIn,
  } = content as Record<string, unknown>;
  if (typeof accessToken !== 'string' || !accessToken || typeof refreshToken !== 'string' || !refreshToken ||
      typeof expiresIn !== 'number' || !Number.isFinite(expiresIn)) {
    throw new BniAuthError(authErrorCode(body, fallback), portal);
  }
  const expiry = new Date(Date.now() + (expiresIn - 120) * 1000);
  if (!Number.isFinite(expiry.getTime())) throw new BniAuthError(fallback, portal);

  // Persist only the token fields so a server response cannot echo credentials into the store.
  return { accessToken, refreshToken, expiresIn, expiresAt: expiry.toISOString() };
}

export class AuthManager {
  readonly cookieJar: CookieJar;
  private readonly config: ReturnType<typeof resolveConfig>;
  private readonly store: TokenStore;
  private readonly operations = new OperationQueue<BniPortal>();
  private readonly refreshes = new Map<BniPortal, Promise<StoredSession>>();
  private readonly discoveredCredentials = new Map<BniPortal, ClientCredentials>();
  private readonly discoveries = new Map<BniPortal, Promise<ClientCredentials>>();

  constructor(private readonly options: BniClientOptions = {}) {
    this.config = resolveConfig(options);
    this.store = options.tokenStore ?? new MemoryTokenStore();
    this.cookieJar = options.cookieJar ?? new CookieJar(this.config.webBaseUrl);
  }

  async loginWithPassword({ username, password, bridgeLegacySession = true }: PasswordLoginOptions): Promise<StoredSession> {
    const credentials = await this.resolvePortalCredentials('identity');
    return this.operations.run('identity', async () => {
      const session = await this.exchange('identity', '/auth-api/authenticate', {
        client_id: credentials.clientId,
        user_id: username,
        password,
      }, credentials);
      this.cookieJar.clear();
      await this.saveSession('identity', session);
      if (bridgeLegacySession) await this.bridgeLegacy(session, username, password);
      return session;
    });
  }

  async authenticateWithMasterToken(masterToken: string, portal: BniPortal = 'identity'): Promise<StoredSession> {
    const credentials = await this.resolvePortalCredentials(portal);
    return this.operations.run(portal, async () => {
      const session = await this.exchange(portal, '/auth-api/authenticate-token',
        portal === 'visitor' ? { masterToken } : { masterToken, variant: 'connect' },
        credentials);
      await this.saveSession(portal, session);
      return session;
    });
  }

  refresh(portal: BniPortal = 'identity'): Promise<StoredSession> {
    return this.startRefresh(portal, false);
  }

  startKeepalive(options: SessionKeepaliveOptions = {}): SessionKeepaliveHandle {
    const portal = options.portal ?? 'identity';
    const intervalMs = options.intervalMs ?? DEFAULT_KEEPALIVE_INTERVAL_MS;
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
      throw new RangeError('intervalMs must be a positive finite number.');
    }

    let stopped = false;
    const timer = setInterval(() => {
      void this.refresh(portal).catch(error => {
        try {
          options.onError?.(error);
        } catch {
          // Never allow an observer error to produce an unhandled rejection.
        }
      });
    }, intervalMs);
    timer.unref?.();

    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
      },
    };
  }

  /** Check for a locally stored session without making a request or rotating tokens. */
  isAuthenticated(portal: BniPortal = 'identity'): Promise<boolean> {
    return this.operations.run(portal, async () => {
      const session = await this.store.get(portal);
      return Boolean(session?.accessToken && session.refreshToken && Number.isFinite(Date.parse(session.expiresAt)));
    });
  }

  async getValidAccessToken(portal: BniPortal = 'identity'): Promise<string> {
    const session = await this.operations.run(portal, () => this.requireSession(portal));
    if (Date.now() >= Date.parse(session.expiresAt)) {
      return (await this.startRefresh(portal, true)).accessToken;
    }
    return session.accessToken;
  }

  invalidateSession(portal: BniPortal = 'identity'): Promise<void> {
    return this.operations.run(portal, () => this.clearSession(portal));
  }

  async logout(): Promise<void> {
    const results = await Promise.allSettled(BNI_PORTALS.map(portal => this.operations.run(portal, async () => {
      try {
        await this.clearSession(portal);
      } finally {
        if (portal === 'identity') await this.logoutLegacy();
      }
    })));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  }

  private startRefresh(portal: BniPortal, onlyIfExpired: boolean): Promise<StoredSession> {
    const pending = this.refreshes.get(portal);
    if (pending) return pending;

    const refresh = this.operations.run(portal, async () => {
      const session = await this.requireSession(portal);
      if (onlyIfExpired && Date.now() < Date.parse(session.expiresAt)) return session;
      const credentials = await this.resolvePortalCredentials(portal);
      try {
        const rotated = await this.exchange(portal, '/auth-api/refresh-token', { value: session.refreshToken }, credentials);
        await this.saveSession(portal, rotated);
        return rotated;
      } catch (error) {
        await this.clearSession(portal);
        if (error instanceof BniSchemaValidationError) throw error;
        if (error instanceof BniAuthError && error.code !== 'authentication_failed') throw error;
        throw new BniAuthError('session_expired', portal);
      }
    }).finally(() => this.refreshes.delete(portal));
    this.refreshes.set(portal, refresh);
    return refresh;
  }

  private async resolvePortalCredentials(portal: BniPortal): Promise<ClientCredentials> {
    const configured = resolveConfiguredCredentials(portal, this.options.clientCredentials);
    if (configured) return configured;

    if (!this.config.autoDiscoverClientCredentials) {
      throw new BniAuthError('missing_client_credentials', portal);
    }

    const cached = this.discoveredCredentials.get(portal);
    if (cached) return cached;

    const pending = this.discoveries.get(portal);
    if (pending) return pending;

    const discovery = this.discoverCredentials(portal)
      .then(credentials => {
        this.discoveredCredentials.set(portal, credentials);
        return credentials;
      })
      .finally(() => this.discoveries.delete(portal));
    this.discoveries.set(portal, discovery);
    return discovery;
  }

  private async discoverCredentials(portal: BniPortal): Promise<ClientCredentials> {
    const pagePath = portal === 'identity' ? '/login/' : SECONDARY_PORTAL_DISCOVERY[portal].pagePath;
    const pageUrl = endpoint(this.config.webBaseUrl, pagePath);
    const { text: html, finalUrl } = await this.fetchPublicText(pageUrl, portal);

    const scriptSrc = html.match(MAIN_SCRIPT_PATTERN)?.[1];
    if (!scriptSrc) throw new BniAuthError('missing_client_credentials', portal);

    let scriptUrl: URL;
    try {
      scriptUrl = new URL(scriptSrc, finalUrl ?? pageUrl);
    } catch {
      throw new BniAuthError('missing_client_credentials', portal);
    }
    if (!['https:', 'http:'].includes(scriptUrl.protocol) ||
        scriptUrl.origin !== pageUrl.origin || scriptUrl.username || scriptUrl.password) {
      throw new BniAuthError('missing_client_credentials', portal);
    }

    const { text: bundle } = await this.fetchPublicText(scriptUrl, portal);
    if (portal === 'identity') {
      const match = bundle.match(IDENTITY_BASIC_AUTH_PATTERN);
      const encoded = this.config.concept === 'CORPORATE' ? match?.[1] : match?.[2];
      if (!encoded) throw new BniAuthError('missing_client_credentials', portal);
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      const separator = decoded.indexOf(':');
      if (separator <= 0 || separator === decoded.length - 1) {
        throw new BniAuthError('missing_client_credentials', portal);
      }
      return {
        clientId: decoded.slice(0, separator),
        clientSecret: decoded.slice(separator + 1),
      };
    }

    const spec = SECONDARY_PORTAL_DISCOVERY[portal];
    const clientId = this.config.concept === 'CORPORATE' ? spec.corporateClientId : spec.connectClientId;
    const secretPattern = new RegExp(`["']${clientId}["'][^;]{0,200}["']([A-Za-z0-9!@#$%^&*._-]{8,64})["']`);
    const clientSecret = bundle.match(secretPattern)?.[1];
    if (!clientSecret) throw new BniAuthError('missing_client_credentials', portal);
    return { clientId, clientSecret };
  }

  private async fetchPublicText(url: URL, portal: BniPortal): Promise<{ text: string; finalUrl?: URL }> {
    let response: Response;
    try {
      response = await this.config.fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      throw new BniAuthError('missing_client_credentials', portal);
    }
    if (!response.ok) {
      await discardBody(response);
      throw new BniAuthError('missing_client_credentials', portal);
    }
    let finalUrl: URL | undefined;
    if (response.url) {
      try {
        finalUrl = new URL(response.url);
      } catch {
        finalUrl = undefined;
      }
    }
    try {
      return { text: await response.text(), finalUrl };
    } catch {
      throw new BniAuthError('missing_client_credentials', portal);
    }
  }

  private async requireSession(portal: BniPortal): Promise<StoredSession> {
    const session = await this.store.get(portal);
    if (!session || !Number.isFinite(Date.parse(session.expiresAt))) {
      if (session) await this.clearSession(portal);
      throw new BniAuthError('session_expired', portal);
    }
    return session;
  }

  private async saveSession(portal: BniPortal, session: StoredSession): Promise<void> {
    await this.store.set(session, portal);
    this.notifySessionChange(portal, session);
  }

  private async clearSession(portal: BniPortal): Promise<void> {
    await this.store.clear(portal);
    this.notifySessionChange(portal, undefined);
  }

  private notifySessionChange(portal: BniPortal, session: StoredSession | undefined): void {
    try {
      const notification = this.options.onSessionChange?.(session && structuredClone(session), portal);
      void Promise.resolve(notification).catch(() => undefined);
    } catch {
      // An observer cannot roll back a persisted session change.
    }
  }

  private async exchange(
    portal: BniPortal,
    path: string,
    body: Record<string, string>,
    credentials: ClientCredentials,
  ): Promise<StoredSession> {
    const { clientId, clientSecret } = credentials;
    const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
    const headers = new Headers({
      'Content-Type': 'application/json',
      Authorization: `Basic ${basic}`,
    });
    if (path === '/auth-api/authenticate') {
      headers.set('Concept', this.config.concept);
      headers.set('suppress-translations', 'y');
      headers.set('authorization-version', 'V2');
    }

    let response: Response;
    let payload: unknown;
    try {
      response = await this.config.fetch(endpoint(this.config.apiBaseUrl, path), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      payload = await readBody(response);
    } catch {
      throw new BniAuthError('authentication_failed', portal);
    }
    const fallback = response.status === 401 ? 'session_expired' : 'authentication_failed';
    if (!response.ok || readApiErrors(payload).length) {
      throw new BniAuthError(authErrorCode(payload, fallback), portal);
    }
    const envelope = this.config.strictValidation ? validateWithSchema(sessionEnvelope, payload, path) : payload;
    return readSession(envelope, portal, fallback);
  }

  private async bridgeLegacy(session: StoredSession, username: string, password: string): Promise<void> {
    const url = endpoint(this.config.webBaseUrl, '/web/j_spring_security_jwt_check');
    this.cookieJar.setCookie('AUTH_INIT', 'Connect', { url, secure: true, maxAge: 28_800 });
    try {
      const headers = new Headers({
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Concept: this.config.concept,
      });
      const cookies = this.cookieJar.getCookieHeader(url);
      if (cookies) headers.set('Cookie', cookies);
      const response = await this.config.fetch(url, {
        method: 'POST',
        headers,
        body: new URLSearchParams({
          j_refresh: session.refreshToken,
          j_access: session.accessToken,
          j_expiry: String(session.expiresIn),
          j_username: username,
          j_password: password,
          j_login_page: endpoint(this.config.webBaseUrl, '/login/').href,
        }),
        redirect: 'manual',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      await discardBody(response);
      if (isLegacySessionExpired(response, url)) throw new BniLegacySessionExpiredError();
      this.cookieJar.setFromSetCookieHeaders(response.headers, url);
      if ((!response.ok && response.status !== 302) ||
          !this.cookieJar.getCookieHeader(endpoint(this.config.webBaseUrl, '/web/secure/keepalive.jsp'))
            .split('; ').some(cookie => cookie.startsWith('JSESSIONID=') && cookie.length > 'JSESSIONID='.length)) {
        throw new BniAuthError('authentication_failed');
      }
    } catch (error) {
      this.cookieJar.clear();
      if (error instanceof BniLegacySessionExpiredError) throw error;
      throw new BniAuthError('authentication_failed');
    }
  }

  private async logoutLegacy(): Promise<void> {
    try {
      const requests = ['/web/logout', '/web/j_spring_security_logout'].map(path => {
        const url = endpoint(this.config.webBaseUrl, path);
        return { url, cookies: this.cookieJar.getCookieHeader(url) };
      });
      this.cookieJar.clear();
      await Promise.allSettled(requests.map(async ({ url, cookies }) => {
        if (!cookies.split('; ').some(cookie => cookie.startsWith('JSESSIONID='))) return;
        const response = await this.config.fetch(url, {
          method: 'GET',
          headers: { Cookie: cookies },
          redirect: 'manual',
          signal: AbortSignal.timeout(this.config.timeoutMs),
        });
        await discardBody(response);
      }));
    } finally {
      this.cookieJar.clear();
    }
  }
}
