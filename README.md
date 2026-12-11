# BNI Connect SDK

A typed TypeScript SDK for the endpoints used by BNI Connect and the public BNI chapter finder. The package uses ESM and requires Node.js 20.18.1 or later.

**Terms of Service.** Use this SDK only with authorization for the accounts, endpoints, data, and actions involved, and in compliance with the [BNI Terms of Service](https://bnitos.com/tos/).

## Quick start

Run `npm ci` and `npm run build` in the SDK checkout. In your application, install the built checkout with `npm install /path/to/bni-connect-sdk`.

Set `BNI_IDENTITY_CLIENT_ID` and `BNI_IDENTITY_CLIENT_SECRET` in your environment. For other portals, replace `IDENTITY` with `VISITOR`, `GROUPS`, `CONNECTIONS`, or `TESTIMONIALS`. You can also pass `clientCredentials: { identity: { clientId, clientSecret } }` to the constructor. Per-portal options take precedence over environment variables.

Choose a persistent token store and run a one-time sign-in with credentials supplied by your application. Use `MacOSKeychainTokenStore` on macOS or `FileTokenStore` with a private path such as `./bni-session.local`. The file store writes session data as JSON with `0600` permissions.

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

On later runs, construct the client with the same Keychain service or file path and call `readDashboard()` without the account password. Sign in again if the refresh session expires. `new BniConnectClient()` defaults to `concept: 'CONNECT'`, a 10-second request timeout, an in-memory token store, and a cookie jar shared by authentication and the legacy transport.

## Authentication lifecycle

- BNI Connect issues an `access_token` with a typical lifetime of two hours and a rotating `refresh_token` with a four-hour lifetime. Authenticated requests refresh on demand starting 120 seconds before access expiry. Concurrent refreshes for the same portal on one client share one in-flight request. Keep the rotated tokens by reusing the same store.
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
| `auth` | Password and master-token sign-in, session status, refresh, and logout |
| `dashboard` | Stats, graphs, flags, permissions, menus, renewal eligibility, and upcoming meetings |
| `members` | Profiles, bios, privacy, addresses, gallery, training, and chapter member lists |
| `slips` | Referral, TYFCB, one-to-one, and CEU slips, plus referral tracking |
| `search` | Advanced member search and cross-chapter search |
| `visitors` | Registration, attendance, visitor search, and organization and chapter lookup |
| `social` | Groups, connections, and testimonials |
| `legacy` | Cookie-backed menus, messages, notifications, email, user history, and keepalive |
| `reports` | All 24 report routes, action menus, table parsing, sort links, and XLS export |
| `public` | Chapter finder, profession and country lookup, invitations, and visitor event data |

Use `api` or `legacyTransport` for lower-level requests using the same auth manager or cookies as the domain modules.

### Reports

| Coverage | Methods |
| --- | --- |
| Typed tables | `getChapterRoster`, `getSummaryPalms`, `getPersonalPalms`, `getPalmsAttendance`, `getAbsenceReport`, `getClassificationsNotInChapter` |
| Performance and membership | `getVpReport`, `getCumulativeVpReport`, `getChapterTrafficLights`, `getMembershipDuesReport`, `getLengthOfMembershipReport`, `getSponsorReport`, `getRegionalLeadershipReport` |
| Visitors and meetings | `getChapterVisitorReport`, `getVisitorRegistrationReport`, `getVisitorNotAttendedReport`, `getMeetingNotesReport`, `getMemberTrainingReport`, `getSpeakerReport` (single chapter or all chapters in a region) |
| Member details | `getMemberDetailsReport`, `getMemberBioReport`, `getMemberCommercialReport`, `getMemberGainsReport`, `getMemberTopsReport` |

Use `getReportsActionMenu` and `getOperationsActionMenu` to discover available actions. `runRawReport` returns raw HTML, tables, and sort and export links where available. The example below writes the XLS when the report provides an export link.

```ts
import { writeFile } from 'node:fs/promises';

const roster = await client.reports.getChapterRoster({ chapterId: authorizedChapterId });
if (roster.exportLinks.export) {
  const { bytes } = await roster.exportXls();
  await writeFile('./roster.xls', bytes);
}
```
