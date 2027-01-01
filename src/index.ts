export { BniConnectClient } from './client.js';
export { createRecognitionAdapter } from './recognition.js';
export type { RecognitionRequest } from './recognition.js';
export { ApiTransport } from './core/api-transport.js';
export type { ApiRequestOptions } from './core/api-transport.js';
export { AuthManager } from './core/auth.js';
export type { PasswordLoginOptions, SessionKeepaliveHandle, SessionKeepaliveOptions } from './core/auth.js';
export { BNI_PORTALS, DEFAULT_WEB_BASE_URL } from './core/config.js';
export type { BniClientOptions, BniConcept, BniPortal, ClientCredentials, ClientCredentialsConfig } from './core/config.js';
export { CookieJar } from './core/cookie-jar.js';
export type { CookieOptions } from './core/cookie-jar.js';
export {
  BniAuthError,
  BniDuplicateSlipError,
  BniError,
  BniHttpError,
  BniLegacySessionExpiredError,
  BniReportIntegrityError,
  BniSchemaValidationError,
  BniWriteNotAllowedError,
  readApiErrors,
} from './core/errors.js';
export type { BniApiError, BniAuthErrorCode, BniReportIntegrityIssue } from './core/errors.js';
export { LegacyTransport } from './core/legacy-transport.js';
export type { LegacyRequestOptions } from './core/legacy-transport.js';
export { OperationQueue } from './core/operation-queue.js';
export type { ParamValue, RequestParams } from './core/request.js';
export { FileTokenStore, MacOSKeychainTokenStore, MemoryTokenStore } from './core/token-store.js';
export type { StoredSession, TokenStore } from './core/token-store.js';
export {
  nonEmptyString,
  nullableString,
  strictNumericString,
  strictReportCurrency,
  strictReportInt,
  validateWithSchema,
} from './core/validation.js';
export * from './modules/dashboard.js';
export * from './modules/legacy.js';
export * from './modules/members.js';
export * from './modules/public.js';
export * from './modules/reports.js';
export * from './modules/search.js';
export * from './modules/slips.js';
export * from './modules/social.js';
export * from './modules/visitors.js';
export * as schemas from './schemas/index.js';
