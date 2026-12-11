import type { z } from 'zod';
import { CookieJar } from './cookie-jar.js';
import { resolveConfig } from './config.js';
import type { BniClientOptions } from './config.js';
import { BniError, BniHttpError, BniLegacySessionExpiredError, BniSchemaValidationError } from './errors.js';
import { appendParams, discardBody, endpoint, isLegacySessionExpired, readBody, requireWrites } from './request.js';
import type { RequestParams } from './request.js';
import { validateWithSchema } from './validation.js';

export interface LegacyRequestOptions<T = unknown> {
  headers?: HeadersInit;
  query?: RequestParams;
  schema?: z.ZodType<T>;
  /** JSON requests use AJAX conventions by default. */
  ajax?: boolean;
  /** Set to false for read-only BNI Connect endpoints that accept POST forms. */
  isWrite?: boolean;
  timeoutMs?: number;
}

type LegacyRawRequestOptions = Omit<LegacyRequestOptions, 'schema'>;

const keepalivePath = '/web/secure/keepalive.jsp';
const keepaliveResponse = '<meta http-equiv="refresh" content="0;url=/web/">';

export class LegacyTransport {
  readonly cookieJar: CookieJar;
  private readonly config: ReturnType<typeof resolveConfig>;

  constructor(options: BniClientOptions = {}) {
    this.config = resolveConfig(options);
    this.cookieJar = options.cookieJar ?? new CookieJar(this.config.webBaseUrl);
  }

  getJson<T>(path: string, { schema, ...options }: LegacyRequestOptions<T> = {}): Promise<T> {
    return this.request('GET', path, (response, url) => this.readJson(response, url, schema), {
      ajax: true, ...options,
    });
  }

  postFormJson<T>(path: string, form: RequestParams, { schema, ...options }: LegacyRequestOptions<T> = {}): Promise<T> {
    return this.request('POST', path, (response, url) => this.readJson(response, url, schema), {
      ajax: true, ...options,
    }, form);
  }

  getHtml(path: string, options?: LegacyRawRequestOptions): Promise<string> {
    return this.request('GET', path, response => response.text(), options);
  }

  postFormHtml(path: string, form: RequestParams, options?: LegacyRawRequestOptions): Promise<string> {
    return this.request('POST', path, response => response.text(), options, form);
  }

  getBinary(path: string, options?: LegacyRawRequestOptions): Promise<ArrayBuffer> {
    return this.request('GET', path, response => response.arrayBuffer(), options);
  }

  async keepalive(): Promise<void> {
    await this.request('GET', keepalivePath, async (response, url) => {
      const body = await response.text();
      if ((response.url && response.url !== url.href) || body.trim() !== keepaliveResponse) {
        throw new BniError('Unexpected response from the BNI Connect keepalive endpoint.');
      }
    });
  }

  private async readJson<T>(response: Response, url: URL, schema?: z.ZodType<T>): Promise<T> {
    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      if (!schema || !this.config.strictValidation || !(error instanceof SyntaxError)) throw error;
      throw new BniSchemaValidationError(url.pathname, [
        { path: '(root)', code: 'invalid_json', message: 'Expected valid JSON' },
      ], 'text');
    }
    return schema
      ? validateWithSchema(schema, data, url.pathname, { strict: this.config.strictValidation })
      : data as T;
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    consume: (response: Response, url: URL) => Promise<T>,
    options: LegacyRawRequestOptions = {},
    form?: RequestParams,
  ): Promise<T> {
    requireWrites(this.config.allowWrites, options.isWrite ?? method === 'POST', method);
    const url = endpoint(this.config.webBaseUrl, path, options.query);
    const headers = new Headers(options.headers);
    if (options.ajax) {
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (!headers.has('Accept')) headers.set('Accept', 'application/json, text/javascript, */*; q=0.01');
      if (method === 'GET' && !url.searchParams.has('_')) url.searchParams.set('_', String(Date.now()));
    }
    const cookies = this.cookieJar.getCookieHeader(url);
    if (cookies) headers.set('Cookie', cookies);

    let body: URLSearchParams | undefined;
    if (form) {
      body = new URLSearchParams();
      appendParams(body, form);
      headers.set('Content-Type', 'application/x-www-form-urlencoded;charset=UTF-8');
    }
    const cookieRevision = this.cookieJar.revision;
    const response = await this.config.fetch(url, {
      method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs ?? this.config.timeoutMs),
    });

    if (isLegacySessionExpired(response, url)) {
      if (this.cookieJar.revision === cookieRevision) this.cookieJar.clear();
      await discardBody(response);
      throw new BniLegacySessionExpiredError();
    }
    if (this.cookieJar.revision === cookieRevision) this.cookieJar.setFromSetCookieHeaders(response.headers, url);
    if (!response.ok) throw new BniHttpError(response.status, url.href, method, await readBody(response));
    return consume(response, url);
  }
}
