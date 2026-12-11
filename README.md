# BNI Connect SDK

A typed TypeScript SDK for the endpoints used by BNI Connect and the public BNI chapter finder. The package uses ESM and requires Node.js 20.18.1 or later.

**Terms of Service.** This is an unofficial SDK talking to BNI Connect's first-party endpoints; it is not affiliated with, endorsed, or approved by BNI. Use this SDK only with authorization for the accounts, endpoints, data, and actions involved, and in compliance with the [BNI Terms of Service](https://bnitos.com/tos/).

## Quick start

Run `npm ci` and `npm run build` in the SDK checkout. In your application, install the built checkout with `npm install /path/to/bni-connect-sdk`.

No OAuth client environment variables are required for basic login, dashboard reads, or slips — the SDK automatically discovers each portal's public OAuth client credentials from BNI Connect's public SPA pages and caches them in memory. Choose a persistent token store and run a one-time sign-in with credentials supplied by your application. Use `MacOSKeychainTokenStore` on macOS or `FileTokenStore` with a private path such as `./bni-session.local`. The file store writes session data as JSON with `0600` permissions.

```ts
import { BniConnectClient, MacOSKeychainTokenStore } from '@bytebot/bni-connect-sdk';

const client = new BniConnectClient({ tokenStore: new MacOSKeychainTokenStore() });
// File alternative: tokenStore: new FileTokenStore('./bni-session.local')

export async function initializeSession(username: string, password: string) {
  await client.auth.loginWithPassword({ username, password });
}

export async function readDashboard() {
  const { content } = await client.dashboard.getStats('SIX_MONTHS');
  return content;
}
```

On later runs, construct the client with the same Keychain service or file path and call `readDashboard()` without the account password. Sign in again if the refresh session expires. `new BniConnectClient()` defaults to `concept: 'CONNECT'`, `autoDiscoverClientCredentials: true`, a 10-second request timeout, an in-memory token store, and a cookie jar shared by authentication and the legacy transport.

## Authentication lifecycle

- BNI Connect issues an `access_token` with a typical lifetime of two hours and a rotating `refresh_token` with a four-hour lifetime. Authenticated requests refresh on demand starting 120 seconds before access expiry. Concurrent refreshes for the same portal on one client share one in-flight request. Keep the rotated tokens by reusing the same store.
- Call `client.auth.startKeepalive({ intervalMs: 2 * 60 * 60 * 1000 })` to periodically rotate a portal's refresh token in the background (defaults to `identity` every 2 hours; calls `unref()` so it never blocks Node exit; returns `{ stop() }`).
- `client.isAuthenticated(portal?)` checks for a local token record and defaults to `identity`. A successful request confirms that the server still accepts the session. `client.auth.authenticateWithMasterToken(masterToken, portal)` establishes a session for another portal using an authorized master token.
- Password sign-in also bridges to a legacy `JSESSIONID` cookie by default. Keep the same client alive for legacy calls and call `await client.legacy.keepalive()` while you need the session. Token stores persist OAuth tokens only. Establish a legacy session again when the cookie expires or the process restarts.
- `await client.logout()` clears the stored sessions for all portals, attempts legacy sign-out when a session cookie is present, and clears the cookie jar.

## Safety and reliability

- `allowWrites: false` blocks mutations on both authenticated transports before dispatch. Pass `allowWrites: true` when constructing a client for authorized mutations. Public invitations use a separate per-call opt-in via `client.public.sendInvitation(invitation, { allowWrites: true })`.
- `strictValidation: true` validates modeled responses with Zod v4. Typed reports use Cheerio to assert their HTML `<th>` headers and validate parsed rows. Response drift raises `BniSchemaValidationError` with the endpoint and sanitized issue paths. `strictValidation: false` allows legacy JSON fallback and relaxes report header checks.
- HTTP `428` from `ApiTransport` raises `BniDuplicateSlipError`. Handle it as a duplicate when submitting slips.
- The package root exports the client, modules, public types, transports, token stores, errors, and validation helpers. Import endpoint schemas via `schemas` and report schemas such as `ChapterRosterRowSchema` directly.

## Modules

| Namespace | Operations |
| --- | --- |
| `auth` | Password and master-token sign-in, session status, refresh, keepalive, and logout |
| `dashboard` | Stats, graphs, flags, permissions, menus, renewal eligibility, and upcoming meetings |
| `members` | Profiles, bios, privacy, addresses, gallery, training, and chapter member lists |
| `slips` | Referral, TYFCB, one-to-one, and CEU slips, plus referral tracking |
| `search` | Advanced member search and cross-chapter search |
| `visitors` | Registration, attendance, visitor search, and organization and chapter lookup |
| `social` | Groups, connections, and testimonials |
| `legacy` | Cookie-backed menus, messages, notifications, email, user history, and keepalive |
| `reports` | All 24 chapter reports, 6 personal member-module reports, action menus, table parsing, sort links, and XLS export |
| `public` | Chapter finder, profession and country lookup, invitations, and visitor event data |

Use `api` or `legacyTransport` for lower-level requests using the same auth manager or cookies as the domain modules.

### Reports

| Coverage | Methods |
| --- | --- |
| Typed tables | `getChapterRoster`, `getSummaryPalms`, `getPersonalPalms`, `getPalmsAttendance`, `getAbsenceReport`, `getClassificationsNotInChapter` |
| Performance and membership | `getVpReport`, `getCumulativeVpReport`, `getChapterTrafficLights`, `getMembershipDuesReport`, `getLengthOfMembershipReport`, `getSponsorReport`, `getRegionalLeadershipReport` |
| Visitors and meetings | `getChapterVisitorReport`, `getVisitorRegistrationReport`, `getVisitorNotAttendedReport`, `getMeetingNotesReport`, `getMemberTrainingReport`, `getSpeakerReport` (single chapter or all chapters in a region) |
| Member details | `getMemberDetailsReport`, `getMemberBioReport`, `getMemberCommercialReport`, `getMemberGainsReport`, `getMemberTopsReport` |
| Personal member-module | `getReferralsGivenReport`, `getTyfcbGivenReport`, `getOneToOneReport`, `getCeuReport`, `getReferralTrackingSheetReport`, `getPersonalMeetingActivitySheetReport` |

Use `getReportsActionMenu` and `getOperationsActionMenu` to discover available actions. `runRawReport` returns raw HTML, tables, and sort and export links where available. The example below writes the XLS when the report provides an export link.

```ts
import { writeFile } from 'node:fs/promises';

const roster = await client.reports.getChapterRoster({ chapterId: authorizedChapterId });
if (roster.exportLinks.export) {
  const { bytes } = await roster.exportXls();
  await writeFile('./roster.xls', bytes);
}
```

## Live sanity check

Run `npm run build` and then `npm run verify:live` to sweep all safe read-only endpoints across all 9 modules, all 5 OAuth portals, all 24 chapter reports, and all 6 personal member-module reports with `allowWrites: false` and `strictValidation: true`.

```bash
BNI_USERNAME=... BNI_PASSWORD=... \
npm run verify:live -- --json ./live-check.json
```

All five portal OAuth credentials (`identity`, `visitor`, `groups`, `connections`, `testimonials`) are auto-discovered at runtime when `BNI_<PORTAL>_CLIENT_ID` / `BNI_<PORTAL>_CLIENT_SECRET` env vars are not set. User credentials may also be supplied via `BNI_USER_FILE` / `BNI_PASS_FILE`. Pass `--probe-validation-errors` to send empty `{}` payloads to the four create-only slip endpoints and verify structured HTTP `400` `apiErrors` without mutating data. Output and JSON reports contain only PII-free structural metadata and exit `0` on success or `1` on any failure.

For automated drift detection, [`.github/workflows/live-drift-sweep.yml`](.github/workflows/live-drift-sweep.yml) runs this sweep weekly (and on manual `workflow_dispatch`) once `BNI_USERNAME` and `BNI_PASSWORD` are set as GitHub Actions repository secrets, uploading the zero-PII JSON report as a workflow artifact and automatically opening, updating, or closing a `[Drift]` issue if BNI Connect changes an API schema, portal bundle, or legacy HTML report.

## FAQ

### How does portal OAuth authentication work without configuring client secrets?

BNI Connect's OAuth endpoints require HTTP Basic portal client credentials. Rather than hardcoding any secrets in this repository (zero BNI secrets are stored here), the SDK **auto-discovers** each portal's public OAuth credentials at runtime from BNI Connect's public login/portal pages (`/login/`, `/web/visitors/`, `/web/groups/`, `/web/connections/`, `/web/testimonials/`) and caches them in memory for the lifetime of the client instance.

You can override any portal explicitly via constructor `clientCredentials` or `BNI_<PORTAL>_CLIENT_ID` / `BNI_<PORTAL>_CLIENT_SECRET` environment variables (where `<PORTAL>` is `IDENTITY`, `VISITOR`, `GROUPS`, `CONNECTIONS`, or `TESTIMONIALS`), or disable runtime discovery completely with `autoDiscoverClientCredentials: false`.

### Is this an official BNI SDK?

No. This is an **unofficial** SDK talking to BNI Connect's first-party endpoints. It is not affiliated with, endorsed, or approved by BNI, and users are responsible for complying with the [BNI Terms of Service](https://bnitos.com/tos/).

### How do I keep a slips-only session alive past 4 hours without re-entering the password?

The slip endpoints (`slips.createTyfcb`, `slips.createOneToOne`, `slips.createCeu`, `slips.createReferral`) use OAuth Bearer tokens only and do **not** require a legacy `JSESSIONID` cookie. Sign in with `bridgeLegacySession: false`, attach a persistent `TokenStore` (`MacOSKeychainTokenStore` or `FileTokenStore`), and run `client.auth.startKeepalive()` so the ~4-hour rotating refresh token stays fresh:

```ts
import { BniConnectClient, FileTokenStore } from '@bytebot/bni-connect-sdk';

const client = new BniConnectClient({
  allowWrites: true,
  tokenStore: new FileTokenStore('./bni-session.local'),
});

await client.auth.loginWithPassword({
  username,
  password,
  bridgeLegacySession: false,
});

const keepalive = client.auth.startKeepalive({
  intervalMs: 2 * 60 * 60 * 1000, // every 2 hours (inside the ~4-hour refresh window)
  onError: (err) => console.error('Session refresh failed:', err),
});

// Later, when shutting down:
keepalive.stop();
```
