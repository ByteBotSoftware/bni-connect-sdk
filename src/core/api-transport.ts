import type { z } from 'zod';
import { AuthManager } from './auth.js';
import { resolveConfig } from './config.js';
import type { BniClientOptions, BniPortal } from './config.js';
import { BniAuthError, BniDuplicateSlipError, BniHttpError } from './errors.js';
import { discardBody, endpoint, readBody, requireWrites } from './request.js';
import type { RequestParams } from './request.js';
import { validateWithSchema } from './validation.js';

export interface ApiRequestOptions<T = unknown> {
  headers?: HeadersInit;
  query?: RequestParams;
  body?: unknown;
  schema?: z.ZodType<T>;
  portal?: BniPortal;
  excludeAuth?: boolean;
  /** Set to false for read-only BNI Connect endpoints that use a mutation verb. */
  isWrite?: boolean;
  timeoutMs?: number;
}

export class ApiTransport {
  private readonly config: ReturnType<typeof resolveConfig>;

  constructor(options: BniClientOptions = {}, readonly auth = new AuthManager(options)) {
    this.config = resolveConfig(options);
  }

  get<T>(path: string, options?: ApiRequestOptions<T>): Promise<T> {
    return this.request<T>('GET', path, options);
  }

  post<T>(path: string, options?: ApiRequestOptions<T>): Promise<T> {
    return this.request<T>('POST', path, options);
  }

  put<T>(path: string, options?: ApiRequestOptions<T>): Promise<T> {
    return this.request<T>('PUT', path, options);
  }

  delete<T>(path: string, options?: ApiRequestOptions<T>): Promise<T> {
    return this.request<T>('DELETE', path, options);
  }

  private async request<T>(method: string, path: string, options: ApiRequestOptions<T> = {}): Promise<T> {
    requireWrites(this.config.allowWrites, options.isWrite ?? method !== 'GET', method);
    const url = endpoint(this.config.apiBaseUrl, path, options.query);
    const headers = new Headers(options.headers);
    const { body, schema } = options;
    const multipart = method !== 'GET' && body instanceof FormData;
    if (multipart) {
      // Fetch must supply the boundary used to encode the FormData.
      headers.delete('Content-Type');
    } else if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const portal = options.portal ?? 'identity';
    const token = options.excludeAuth ? undefined : await this.auth.getValidAccessToken(portal);
    if (token !== undefined) headers.set('Authorization', `Bearer ${token}`);

    const response = await this.config.fetch(url, {
      method,
      headers,
      body: method === 'GET' ? undefined : multipart ? body : JSON.stringify(body),
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeoutMs ?? this.config.timeoutMs),
    });
    if (response.status === 401) {
      await this.auth.invalidateSession(portal);
      await discardBody(response);
      throw new BniAuthError('session_expired', portal);
    }

    const payload = await readBody(response);
    if (response.status === 428) throw new BniDuplicateSlipError(url.href, method, payload);
    if (!response.ok) throw new BniHttpError(response.status, url.href, method, payload);
    return schema
      ? validateWithSchema(schema, payload, url.pathname, { strict: this.config.strictValidation })
      : payload as T;
  }
}
