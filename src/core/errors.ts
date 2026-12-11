import type { BniPortal } from './config.js';

export class BniError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class BniSchemaValidationError extends BniError {
  readonly endpoint: string;

  constructor(
    endpoint: string,
    public readonly issues: ReadonlyArray<{ path: string; message: string; code: string }>,
    public readonly receivedType: string,
  ) {
    const path = URL.canParse(endpoint) ? new URL(endpoint).pathname : endpoint.replace(/[?#].*$/s, '');
    const details = issues.map(({ path, message }) => `${path} (${message})`).join(', ');
    super(`Unexpected BNI Connect response at ${path} (received ${receivedType}). ${details}`);
    this.endpoint = path;
  }
}

export type BniAuthErrorCode =
  | 'invalidcredentials'
  | 'blockedaccount'
  | 'toomanyattempts'
  | 'session_expired'
  | 'missing_client_credentials'
  | 'authentication_failed';

const authMessages: Record<BniAuthErrorCode, string> = {
  invalidcredentials: 'BNI Connect rejected the username or password.',
  blockedaccount: 'The BNI Connect account is blocked.',
  toomanyattempts: 'BNI Connect reported too many sign-in attempts.',
  session_expired: 'The BNI Connect session has expired.',
  missing_client_credentials: 'Configure the OAuth client ID and secret for this BNI Connect session.',
  authentication_failed: 'BNI Connect authentication failed.',
};

export class BniAuthError extends BniError {
  constructor(
    public readonly code: BniAuthErrorCode,
    public readonly portal: BniPortal = 'identity',
  ) {
    super(authMessages[code]);
  }
}

export interface BniApiError {
  errorCode: string;
  message?: string;
}

function isApiError(value: unknown): value is BniApiError {
  return typeof value === 'object' && value !== null &&
    'errorCode' in value && typeof value.errorCode === 'string' &&
    (!('message' in value) || typeof value.message === 'string');
}

export function readApiErrors(body: unknown): BniApiError[] {
  if (typeof body !== 'object' || body === null || !('error' in body)) return [];
  const error = body.error;
  if (typeof error !== 'object' || error === null || !('apiErrors' in error)) return [];
  const items = Array.isArray(error.apiErrors) ? error.apiErrors : [error.apiErrors];
  return items.filter(isApiError);
}

export class BniHttpError extends BniError {
  public readonly apiErrors: BniApiError[];

  constructor(
    public readonly status: number,
    public readonly url: string,
    public readonly method: string,
    public readonly body: unknown,
  ) {
    super(`BNI Connect returned HTTP ${status} for ${method} ${new URL(url).pathname}.`);
    this.apiErrors = readApiErrors(body);
  }
}

export class BniDuplicateSlipError extends BniHttpError {
  public readonly bypassHint: boolean;

  constructor(url: string, method: string, body: unknown) {
    super(428, url, method, body);
    this.bypassHint = new URL(url).pathname.replace(/\/$/, '').endsWith('/one2one');
  }
}

export class BniWriteNotAllowedError extends BniError {
  constructor(public readonly method: string) {
    super(`Enable allowWrites to send this ${method} request to BNI Connect.`);
  }
}

export class BniLegacySessionExpiredError extends BniError {
  constructor() {
    super('The BNI Connect legacy session has expired.');
  }
}
