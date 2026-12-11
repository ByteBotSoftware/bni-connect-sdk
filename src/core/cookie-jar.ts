import { DEFAULT_WEB_BASE_URL } from './config.js';
import { BniError } from './errors.js';

export interface CookieOptions {
  url?: string | URL;
  path?: string;
  secure?: boolean;
  /** Lifetime in seconds. */
  maxAge?: number;
}

interface Cookie {
  name: string;
  value: string;
  host: string;
  path: string;
  secure: boolean;
  expiresAt?: number;
}

function validCookiePair(name: string, value: string): boolean {
  return /^[!#$%&'*+.^_|~\w-]+$/.test(name) && !/[\s;,\x00-\x1f\x7f]/.test(value);
}

/** Cookie storage scoped to each issuing host and cookie path. */
export class CookieJar {
  private readonly cookies = new Map<string, Cookie>();
  private readonly defaultUrl: URL;
  private resets = 0;

  constructor(baseUrl = DEFAULT_WEB_BASE_URL) {
    this.defaultUrl = new URL('/web/', baseUrl);
  }

  setCookie(name: string, value: string, options: CookieOptions = {}): void {
    const url = new URL(options.url ?? this.defaultUrl);
    this.store({
      name,
      value,
      host: url.hostname,
      path: options.path ?? '/web',
      secure: options.secure ?? url.protocol === 'https:',
      expiresAt: options.maxAge === undefined ? undefined : Date.now() + options.maxAge * 1000,
    });
  }

  setFromSetCookieHeaders(headers: Headers | readonly string[], requestUrl: string | URL = this.defaultUrl): void {
    const url = new URL(requestUrl);
    const lines = headers instanceof Headers
      ? headers.getSetCookie?.() ?? headers.get('Set-Cookie')?.split(/,\s*(?=[^=\s;,]+=)/) ?? []
      : headers;
    for (const line of lines) {
      const [pair, ...parts] = line.split(';');
      const separator = pair?.indexOf('=') ?? -1;
      if (!pair || separator <= 0) continue;

      const attributes = new Map(parts.map(part => {
        const separator = part.indexOf('=');
        return separator < 0
          ? [part.trim().toLowerCase(), '']
          : [part.slice(0, separator).trim().toLowerCase(), part.slice(separator + 1).trim()];
      }));
      const domain = attributes.get('domain')?.replace(/^\./, '').toLowerCase();
      if (domain && url.hostname !== domain && !url.hostname.endsWith(`.${domain}`)) continue;

      const cookiePath = attributes.get('path');
      const maxAge = attributes.get('max-age');
      const expires = Date.parse(attributes.get('expires') ?? '');
      const expiresAt = maxAge && /^-?\d+$/.test(maxAge)
        ? Date.now() + Number(maxAge) * 1000
        : Number.isFinite(expires) ? expires : undefined;

      this.store({
        name: pair.slice(0, separator).trim(),
        value: pair.slice(separator + 1).trim(),
        host: url.hostname,
        path: cookiePath?.startsWith('/') ? cookiePath : (url.pathname.slice(0, url.pathname.lastIndexOf('/')) || '/'),
        secure: attributes.has('secure'),
        expiresAt,
      });
    }
  }

  getCookieHeader(requestUrl: string | URL = this.defaultUrl): string {
    const url = new URL(requestUrl);
    return this.activeCookies()
      .filter(cookie => {
        const matchesPath = url.pathname === cookie.path ||
          url.pathname.startsWith(cookie.path.endsWith('/') ? cookie.path : `${cookie.path}/`);
        return url.hostname === cookie.host && matchesPath && (!cookie.secure || url.protocol === 'https:');
      })
      .sort((a, b) => b.path.length - a.path.length)
      .map(cookie => `${cookie.name}=${cookie.value}`)
      .join('; ');
  }

  /** Changes on clear so in-flight responses cannot restore a discarded session. */
  get revision(): number {
    return this.resets;
  }

  clear(): void {
    this.cookies.clear();
    this.resets += 1;
  }

  /** The returned JSON contains session cookies and should be stored privately. */
  serialize(): string {
    return JSON.stringify({ baseUrl: this.defaultUrl.origin, cookies: this.activeCookies() });
  }

  static deserialize(serialized: string): CookieJar {
    const data = JSON.parse(serialized) as { baseUrl: string; cookies: Cookie[] } | null;
    if (!data || typeof data.baseUrl !== 'string' || !Array.isArray(data.cookies)) {
      throw new BniError('Invalid BNI Connect cookie jar data.');
    }
    const jar = new CookieJar(data.baseUrl);
    for (const cookie of data.cookies) {
      if (!cookie || typeof cookie.name !== 'string' || typeof cookie.value !== 'string' ||
          typeof cookie.host !== 'string' || typeof cookie.path !== 'string' ||
          typeof cookie.secure !== 'boolean' ||
          (cookie.expiresAt !== undefined && !Number.isFinite(cookie.expiresAt))) {
        throw new BniError('Invalid BNI Connect cookie jar entry.');
      }
      jar.store(cookie);
    }
    return jar;
  }

  private store(cookie: Cookie): void {
    if (!validCookiePair(cookie.name, cookie.value) || !cookie.path.startsWith('/')) return;
    const key = JSON.stringify([cookie.host, cookie.path, cookie.name]);
    if (cookie.expiresAt !== undefined && cookie.expiresAt <= Date.now()) {
      this.cookies.delete(key);
    } else {
      this.cookies.set(key, cookie);
    }
  }

  private activeCookies(): Cookie[] {
    const now = Date.now();
    for (const [key, cookie] of this.cookies) {
      if (cookie.expiresAt !== undefined && cookie.expiresAt <= now) this.cookies.delete(key);
    }
    return [...this.cookies.values()];
  }
}
