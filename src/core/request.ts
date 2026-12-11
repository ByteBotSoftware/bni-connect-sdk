import { BniError, BniWriteNotAllowedError } from './errors.js';

export type ParamValue = string | number | boolean;
export type RequestParams = URLSearchParams | Record<
  string,
  ParamValue | readonly ParamValue[] | null | undefined
>;

export function appendParams(target: URLSearchParams, params: RequestParams): void {
  if (params instanceof URLSearchParams) {
    params.forEach((value, key) => target.append(key, value));
    return;
  }
  for (const [key, item] of Object.entries(params)) {
    if (item == null) continue;
    for (const value of Array.isArray(item) ? item : [item]) {
      target.append(key, String(value));
    }
  }
}

export function endpoint(baseUrl: string, path: string, query?: RequestParams): URL {
  const base = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  const url = new URL(path, base);
  if (!['https:', 'http:'].includes(base.protocol) ||
      url.origin !== base.origin || url.username || url.password) {
    throw new BniError('The request must target the configured BNI Connect origin.');
  }
  if (query) appendParams(url.searchParams, query);
  url.hash = '';
  return url;
}

export function requireWrites(allowWrites: boolean, isWrite: boolean, method: string): void {
  if (isWrite && !allowWrites) throw new BniWriteNotAllowedError(method);
}

export function isLegacySessionExpired(response: Response, url: URL): boolean {
  if (response.status === 401 || response.headers.has('Session-Timeout')) return true;

  const location = response.headers.get('Location');
  if (response.status === 302 && location) {
    const destination = parseUrl(location, url);
    if (destination && isLoginPath(destination.pathname)) return true;
  }
  const finalUrl = response.redirected ? parseUrl(response.url) : null;
  return !!finalUrl && isLoginPath(finalUrl.pathname);
}

function parseUrl(input: string, base?: URL): URL | undefined {
  try {
    return new URL(input, base);
  } catch {
    return undefined;
  }
}

function isLoginPath(path: string): boolean {
  const trimmed = path.replace(/\/$/, '');
  return trimmed === '/login' || trimmed === '/web/open/login';
}

export async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export async function discardBody(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}
