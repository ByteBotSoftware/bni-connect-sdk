import type { CookieJar } from './cookie-jar.js';
import { BniAuthError } from './errors.js';
import type { StoredSession, TokenStore } from './token-store.js';

export type BniConcept = 'CONNECT' | 'CORPORATE';

export const BNI_PORTALS = ['identity', 'visitor', 'groups', 'connections', 'testimonials'] as const;
export type BniPortal = (typeof BNI_PORTALS)[number];

export interface ClientCredentials {
  clientId: string;
  clientSecret: string;
}

/** Per-portal credentials override BNI_<PORTAL>_CLIENT_ID and BNI_<PORTAL>_CLIENT_SECRET. */
export type ClientCredentialsConfig = Partial<Record<BniPortal, ClientCredentials>>;

export interface BniClientOptions {
  concept?: BniConcept;
  apiBaseUrl?: string;
  webBaseUrl?: string;
  timeoutMs?: number;
  allowWrites?: boolean;
  /** Defaults to true. When false, responses that fail a schema check use the legacy behavior. */
  strictValidation?: boolean;
  tokenStore?: TokenStore;
  cookieJar?: CookieJar;
  fetch?: typeof globalThis.fetch;
  clientCredentials?: ClientCredentialsConfig;
  /** Defaults to true. Discovers portal OAuth client credentials from public BNI Connect SPA bundles when not explicitly configured. */
  autoDiscoverClientCredentials?: boolean;
  onSessionChange?: (session: StoredSession | undefined, portal: BniPortal) => void | Promise<void>;
}

export const DEFAULT_WEB_BASE_URL = 'https://www.bniconnectglobal.com';

export function resolveConfig(options: BniClientOptions) {
  const concept = options.concept ?? 'CONNECT';
  return {
    concept,
    apiBaseUrl: options.apiBaseUrl ?? 'https://api.bniconnectglobal.com',
    webBaseUrl: options.webBaseUrl ?? (
      concept === 'CORPORATE' ? 'https://cc.bniconnectglobal.com' : DEFAULT_WEB_BASE_URL
    ),
    timeoutMs: options.timeoutMs ?? 10_000,
    allowWrites: options.allowWrites ?? false,
    strictValidation: options.strictValidation ?? true,
    autoDiscoverClientCredentials: options.autoDiscoverClientCredentials ?? true,
    fetch: options.fetch ?? globalThis.fetch,
  };
}

export function resolveConfiguredCredentials(
  portal: BniPortal,
  credentials: ClientCredentialsConfig | undefined,
): ClientCredentials | undefined {
  const prefix = `BNI_${portal.toUpperCase()}`;
  const clientId = credentials?.[portal]?.clientId ?? process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = credentials?.[portal]?.clientSecret ?? process.env[`${prefix}_CLIENT_SECRET`];
  if (!clientId || !clientSecret) {
    return undefined;
  }
  return { clientId, clientSecret };
}

export function resolveCredentials(
  portal: BniPortal,
  credentials: ClientCredentialsConfig | undefined,
): ClientCredentials {
  const configured = resolveConfiguredCredentials(portal, credentials);
  if (!configured) {
    throw new BniAuthError('missing_client_credentials', portal);
  }
  return configured;
}
