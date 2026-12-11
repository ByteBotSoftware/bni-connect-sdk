#!/usr/bin/env node
/**
 * Reusable zero-PII live sanity-check script for @bytebot/bni-connect-sdk.
 *
 * Security invariants:
 * - Zero hardcoded secrets, client IDs, client secrets, real IDs, or PII.
 * - Works zero-config using the SDK's built-in portal OAuth credential auto-discovery
 *   for all 5 portals (identity, visitor, groups, connections, testimonials).
 * - Optional OAuth overrides may still be supplied via standard SDK env vars:
 *     BNI_IDENTITY_CLIENT_ID / BNI_IDENTITY_CLIENT_SECRET (optional)
 *     BNI_VISITOR_CLIENT_ID / BNI_VISITOR_CLIENT_SECRET (optional)
 *     BNI_GROUPS_CLIENT_ID / BNI_GROUPS_CLIENT_SECRET (optional)
 *     BNI_CONNECTIONS_CLIENT_ID / BNI_CONNECTIONS_CLIENT_SECRET (optional)
 *     BNI_TESTIMONIALS_CLIENT_ID / BNI_TESTIMONIALS_CLIENT_SECRET (optional)
 * - Reads user credentials from BNI_USERNAME / BNI_PASSWORD or BNI_USER_FILE / BNI_PASS_FILE.
 * - Defaults strictly to allowWrites: false and strictValidation: true.
 * - Prints and writes ONLY PII-free structural metadata (pass/fail, timings, Zod issue paths,
 *   row/table counts, and structural JS types — never raw string values, names, emails, phones,
 *   IDs, or tokens).
 * - Optional --probe-validation-errors sends empty {} ONLY to the 4 create-only slip endpoints
 *   (PUT /member-api/slips/{referral,TYFCB,one2one,CEU}) and verifies HTTP 400 with structured
 *   error.apiErrors (non-mutating server validation check).
 * - Optional --json <path> writes the strictly PII-free structural report to disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import { BniConnectClient, BniHttpError, BniSchemaValidationError } from '../dist/index.js';

const HELP_TEXT = `Usage: node scripts/verify-live.mjs [options]

Options:
  --probe-validation-errors  Send empty {} to the 4 create-only slip endpoints and verify HTTP 400 apiErrors
  --json <path>              Write a strictly PII-free structural JSON report to <path>
  -h, --help                 Show this help text

Environment variables:
  BNI_USERNAME / BNI_PASSWORD (or BNI_USER_FILE / BNI_PASS_FILE)   Required user credentials
  BNI_IDENTITY_CLIENT_ID / BNI_IDENTITY_CLIENT_SECRET              Optional OAuth override (auto-discovered by default)
  BNI_VISITOR_CLIENT_ID / BNI_VISITOR_CLIENT_SECRET                Optional OAuth override (auto-discovered by default)
  BNI_GROUPS_CLIENT_ID / BNI_GROUPS_CLIENT_SECRET                  Optional OAuth override (auto-discovered by default)
  BNI_CONNECTIONS_CLIENT_ID / BNI_CONNECTIONS_CLIENT_SECRET        Optional OAuth override (auto-discovered by default)
  BNI_TESTIMONIALS_CLIENT_ID / BNI_TESTIMONIALS_CLIENT_SECRET      Optional OAuth override (auto-discovered by default)
`;

function parseArgs(argv) {
  let probeValidationErrors = false;
  let jsonOutPath = null;
  let showHelp = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      showHelp = true;
    } else if (arg === '--probe-validation-errors') {
      probeValidationErrors = true;
    } else if (arg === '--json') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('--json requires a file path argument');
      }
      jsonOutPath = next;
      i += 1;
    } else if (arg.startsWith('--json=')) {
      jsonOutPath = arg.slice('--json='.length);
      if (!jsonOutPath) throw new Error('--json requires a file path argument');
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { probeValidationErrors, jsonOutPath, showHelp };
}

function readSecretFromFileOrEnv(fileEnv, rawEnv) {
  const filePath = process.env[fileEnv];
  if (filePath) {
    const value = fs.readFileSync(filePath, 'utf8').trim();
    if (value) return value;
  }
  const raw = process.env[rawEnv];
  if (raw && raw.trim()) return raw.trim();
  throw new Error(`Missing credential: set ${rawEnv} or ${fileEnv}`);
}

function hasPortalEnv(portal) {
  const prefix = `BNI_${portal.toUpperCase()}`;
  return Boolean(process.env[`${prefix}_CLIENT_ID`] && process.env[`${prefix}_CLIENT_SECRET`]);
}

function formatMdy(date) {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

/** Convert any JSON value into a strictly PII-free structural schema. */
function toShape(value, depth = 0) {
  if (depth > 6) return '<max-depth>';
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) {
    if (value.length === 0) return { _type: 'array', length: 0, item: 'empty' };
    const sample = value.slice(0, 5).map(v => toShape(v, depth + 1));
    return { _type: 'array', length: value.length, item: mergeShapes(sample) };
  }
  if (typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      out[key] = toShape(value[key], depth + 1);
    }
    return out;
  }
  if (typeof value === 'string') {
    if (value === '') return 'string(empty)';
    if (/^\d+$/.test(value)) return 'string(int)';
    if (/^\d+\.\d+$/.test(value)) return 'string(decimal)';
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) return 'string(iso-date)';
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return 'string(mdy-date)';
    if (value.startsWith('http://') || value.startsWith('https://')) return 'string(url)';
    return 'string';
  }
  return typeof value;
}

function mergeShapes(shapes) {
  if (shapes.length === 1) return shapes[0];
  const allObjects = shapes.every(s => s && typeof s === 'object' && !Array.isArray(s) && !('_type' in s));
  if (allObjects) {
    const merged = {};
    const keys = new Set(shapes.flatMap(s => Object.keys(s)));
    for (const k of [...keys].sort()) {
      const vals = shapes.map(s => (k in s ? s[k] : 'absent'));
      merged[k] = mergeShapes(vals);
    }
    return merged;
  }
  const uniq = [];
  const seen = new Set();
  for (const s of shapes) {
    const sig = JSON.stringify(s);
    if (!seen.has(sig)) {
      seen.add(sig);
      uniq.push(s);
    }
  }
  return uniq.length === 1 ? uniq[0] : { _oneOf: uniq };
}

/** Produce a strictly PII-free summary of a typed or raw report result. */
function summarizeReport(result) {
  if (!result || typeof result !== 'object') return toShape(result);
  const summary = {
    hasExport: Boolean(result.exportLinks?.export),
    hasExportWithoutHeaders: Boolean(result.exportLinks?.exportWithoutHeaders),
    sortLinkCount: Array.isArray(result.sortLinks) ? result.sortLinks.length : 0,
  };
  if (Array.isArray(result.rows)) {
    summary.rowCount = result.rows.length;
    summary.rowShape = result.rows.length > 0 ? toShape(result.rows[0]) : 'empty';
  }
  if (Array.isArray(result.tables)) {
    summary.tableCount = result.tables.length;
    summary.tables = result.tables.slice(0, 6).map(t => ({
      headerCount: Array.isArray(t.headers) ? t.headers.length : 0,
      rowCount: Array.isArray(t.rows) ? t.rows.length : 0,
    }));
  }
  if (Array.isArray(result.months)) summary.monthCount = result.months.length;
  if (Array.isArray(result.members)) summary.memberCount = result.members.length;
  if (Array.isArray(result.sponsoredMembers)) summary.sponsoredCount = result.sponsoredMembers.length;
  if (Array.isArray(result.trainings)) summary.trainingCount = result.trainings.length;
  return summary;
}

function sanitizeError(err) {
  const out = {
    errorType: err?.constructor?.name ?? 'Error',
  };
  if (err instanceof BniHttpError) {
    out.httpStatus = err.status;
    out.apiErrors = err.apiErrors?.map(e => ({ errorCode: e.errorCode })) ?? [];
  }
  if (err instanceof BniSchemaValidationError) {
    out.endpoint = err.endpoint;
    out.receivedType = err.receivedType;
    out.issues = err.issues;
  }
  if (typeof err?.code === 'string') {
    out.code = err.code;
  }
  return out;
}

async function runCheck(results, section, name, fn, summarizer = toShape) {
  const t0 = Date.now();
  try {
    const data = await fn();
    const entry = { section, name, status: 'pass', ok: true, ms: Date.now() - t0, shape: summarizer(data) };
    results.push(entry);
    console.log(`PASS  [${section}] ${name} (${entry.ms}ms)`);
    return data;
  } catch (err) {
    const details = sanitizeError(err);
    const entry = {
      section,
      name,
      ms: Date.now() - t0,
      ...details,
      status: 'fail',
      ok: false,
    };
    results.push(entry);
    const suffix = details.httpStatus ? ` HTTP ${details.httpStatus}` : (details.code ? ` (${details.code})` : '');
    console.log(`FAIL  [${section}] ${name} -> ${details.errorType}${suffix}`);
    return undefined;
  }
}

function recordSkip(results, section, name, reason) {
  results.push({ section, name, status: 'skip', ok: true, ms: 0, reason });
  console.log(`SKIP  [${section}] ${name} (${reason})`);
}

function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractEncryptedChapterId(formHtml) {
  const tagMatch = formHtml.match(/<[^>]*\b(?:id|name)=["']encryptChapterIdParam["'][^>]*>/i);
  if (!tagMatch) return '';
  const valueMatch = tagMatch[0].match(/\bvalue=["']([^"']+)["']/i);
  if (!valueMatch) return '';
  const raw = valueMatch[1].trim();
  return raw ? safeDecodeURIComponent(raw) : '';
}

function extractEncryptedMembershipId(formHtml) {
  const selectMatch = formHtml.match(/<select\b[^>]*\b(?:id|name)=["']membershipIdMemberPersonalVP["'][^>]*>([\s\S]*?)<\/select>/i);
  if (!selectMatch) return '';
  for (const match of selectMatch[1].matchAll(/<option\b[^>]*\bvalue=["']([^"']*)["'][^>]*>/gi)) {
    const raw = match[1].trim();
    if (raw) return safeDecodeURIComponent(raw);
  }
  return '';
}

function extractFirstEventTypeId(formHtml) {
  const selectMatch = formHtml.match(/<select[^>]+(?:id|name)=["'][^"']*eventType[^"']*["'][^>]*>([\s\S]*?)<\/select>/i);
  const scope = selectMatch ? selectMatch[1] : formHtml;
  for (const match of scope.matchAll(/<option[^>]+value=["']([^"']+)["']/gi)) {
    const val = match[1].trim();
    if (val && val !== '-1' && val !== '0') return val;
  }
  return '';
}

async function main() {
  const { probeValidationErrors, jsonOutPath, showHelp } = parseArgs(process.argv.slice(2));
  if (showHelp) {
    console.log(HELP_TEXT);
    return;
  }

  const username = readSecretFromFileOrEnv('BNI_USER_FILE', 'BNI_USERNAME');
  const password = readSecretFromFileOrEnv('BNI_PASS_FILE', 'BNI_PASSWORD');

  const secondaryPortals = ['visitor', 'groups', 'connections', 'testimonials'];
  const configuredPortals = ['identity', ...secondaryPortals];
  const envOverridePortals = configuredPortals.filter(hasPortalEnv);
  console.log(`Portals: ${configuredPortals.map(p => `${p} (${hasPortalEnv(p) ? 'env' : 'auto-discover'})`).join(', ')}`);

  const client = new BniConnectClient({
    allowWrites: false,
    strictValidation: true,
    timeoutMs: 25_000,
  });

  const results = [];
  const now = new Date();
  const daysAgo = n => new Date(now.getTime() - n * 86_400_000);
  const startDate = formatMdy(daysAgo(90));
  const startDate30 = formatMdy(daysAgo(30));
  const endDate = formatMdy(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonth = String(prevMonthDate.getMonth() + 1).padStart(2, '0');
  const prevYear = String(prevMonthDate.getFullYear());
  const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const fromMonth = String(threeMonthsAgo.getMonth() + 1).padStart(2, '0');
  const fromYear = String(threeMonthsAgo.getFullYear());

  try {
    const session = await runCheck(
      results,
      'auth',
      'loginWithPassword',
      () => client.auth.loginWithPassword({ username, password, bridgeLegacySession: true }),
      s => ({ hasAccessToken: Boolean(s.accessToken), hasRefreshToken: Boolean(s.refreshToken), expiresIn: s.expiresIn }),
    );
    if (!session) {
      throw new Error('Identity authentication failed; aborting remaining authenticated checks');
    }

    const portalReady = { identity: true };
    for (const portal of secondaryPortals) {
      const portalSession = await runCheck(
        results,
        'auth',
        `authenticateWithMasterToken(${portal})`,
        () => client.auth.authenticateWithMasterToken(session.accessToken, portal),
        s => ({ hasAccessToken: Boolean(s.accessToken), hasRefreshToken: Boolean(s.refreshToken), expiresIn: s.expiresIn }),
      );
      portalReady[portal] = Boolean(portalSession);
    }

    // 1. Dashboard module (read-only)
    const coreProfile = await runCheck(results, 'dashboard', 'getCoreProfile', () => client.dashboard.getCoreProfile());
    const userInfo = await runCheck(results, 'legacy', 'getUserInfo', () => client.legacy.getUserInfo());
    await runCheck(results, 'dashboard', 'getRenewalEligibility', () => client.dashboard.getRenewalEligibility());
    for (const tf of ['SIX_MONTHS', 'TWELVE_MONTHS', 'LIFETIME']) {
      await runCheck(results, 'dashboard', `getStats(${tf})`, () => client.dashboard.getStats(tf));
      await runCheck(results, 'dashboard', `getGraphStats(${tf})`, () => client.dashboard.getGraphStats(tf));
    }
    await runCheck(results, 'dashboard', 'getFlags', () => client.dashboard.getFlags());
    await runCheck(results, 'dashboard', 'getNavMenu', () => client.dashboard.getNavMenu());
    await runCheck(results, 'dashboard', 'getMessageInfo', () => client.dashboard.getMessageInfo());
    await runCheck(results, 'dashboard', 'getChatbotInfo', () => client.dashboard.getChatbotInfo());
    await runCheck(results, 'dashboard', 'getProfileComplete', () => client.dashboard.getProfileComplete());
    await runCheck(results, 'dashboard', 'getUpcomingMeetings', () => client.dashboard.getUpcomingMeetings());
    for (const slipType of ['REFERRAL', 'ONE_TO_ONE', 'TYFCB']) {
      await runCheck(results, 'dashboard', `getCrossChapterEnabled(${slipType})`, () => client.dashboard.getCrossChapterEnabled(slipType));
    }
    await runCheck(results, 'dashboard', 'getLanguage', () => client.dashboard.getLanguage('en_US'));
    await runCheck(results, 'dashboard', 'getQuickMenu', () => client.dashboard.getQuickMenu());
    await runCheck(results, 'dashboard', 'getBuildDetails', () => client.dashboard.getBuildDetails());
    const dashFilter = await runCheck(results, 'dashboard', 'getFilterMenu', () => client.dashboard.getFilterMenu());

    // Resolve org/member scope strictly in memory (never logged or serialized).
    const firstCountry = dashFilter?.menuJsonVO?.[0];
    const firstRegion = firstCountry?.sub?.[0];
    const firstChapter = firstRegion?.sub?.[0];
    const resolvedCountryId = firstCountry?.id !== undefined ? String(firstCountry.id) : '';
    const resolvedCountryName = String(firstCountry?.name ?? '');
    const resolvedRegionId = firstRegion?.id !== undefined ? String(firstRegion.id) : '';
    const resolvedRegionName = String(firstRegion?.name ?? '');
    const resolvedChapterId = firstChapter?.id !== undefined ? String(firstChapter.id) : '';
    const resolvedChapterName = String(firstChapter?.name ?? '');
    const userId = Number(coreProfile?.content?.userLocale?.userId ?? userInfo?.userId ?? 0);
    const memberId = Number(coreProfile?.content?.memberInfo?.memberId ?? 0);

    // 2. Slips module (read-only)
    await runCheck(results, 'slips', 'getCeuDefaults', () => client.slips.getCeuDefaults());
    await runCheck(results, 'slips', 'isValidTrackingDateRange', () =>
      client.slips.isValidTrackingDateRange({ startDate: startDate30, endDate }),
    );
    await runCheck(results, 'slips', 'listTrackedReferrals', () =>
      client.slips.listTrackedReferrals({ startDate: startDate30, endDate, status: '' }),
    );

    // 3. Members module (read-only)
    await runCheck(results, 'members', 'getHome', () => client.members.getHome());
    await runCheck(results, 'members', 'getProfile', () => client.members.getProfile());
    await runCheck(results, 'members', 'getBio', () => client.members.getBio());
    await runCheck(results, 'members', 'getPrivacy', () => client.members.getPrivacy());
    await runCheck(results, 'members', 'getManagePrivacy', () => client.members.getManagePrivacy());
    await runCheck(results, 'members', 'getPrivacySettings', () => client.members.getPrivacySettings());
    await runCheck(results, 'members', 'getTrainings', () => client.members.getTrainings());
    await runCheck(results, 'members', 'getImageGallery', () => client.members.getImageGallery(10));
    await runCheck(results, 'members', 'getMembershipDuration', () => client.members.getMembershipDuration());
    await runCheck(results, 'members', 'getAvailableChapterMembers(REFERRAL)', () =>
      client.members.getAvailableChapterMembers({ alphabetical: true, validateMemberStatus: true, slipType: 'REFERRAL' }),
    );
    await runCheck(results, 'members', 'getAvailableChapterMembers(TYFCB+nonMembers)', () =>
      client.members.getAvailableChapterMembers({ alphabetical: true, validateMemberStatus: true, includeNonMembers: true, slipType: 'TYFCB' }),
    );
    await runCheck(results, 'members', 'getProfessionalDetails', () => client.members.getProfessionalDetails());
    await runCheck(results, 'members', 'getPaymentSettings', () => client.members.getPaymentSettings());
    await runCheck(results, 'members', 'getTimezones', () => client.members.getTimezones());
    await runCheck(results, 'members', 'getLanguages', () => client.members.getLanguages());
    await runCheck(results, 'members', 'getCountries', () => client.members.getCountries());

    // 4. Search module (read-only)
    await runCheck(results, 'search', 'searchMembersAdvanced', () =>
      client.search.searchMembersAdvanced({
        search_keywords: 'accounting',
        locale_code: 'en_US',
        concept_id: 1,
        page_no: 1,
        per_page: 5,
      }),
    );
    await runCheck(results, 'search', 'searchCrossChapter', () =>
      client.search.searchCrossChapter({
        company: '',
        firstName: 'John',
        lastName: 'Smith',
        includeMe: false,
        pageNumber: 1,
        pageSize: 5,
      }),
    );

    // 5. Legacy module (read-only)
    await runCheck(results, 'legacy', 'getLocale', () => client.legacy.getLocale());
    await runCheck(results, 'legacy', 'getDataTableLanguage', () => client.legacy.getDataTableLanguage());
    await runCheck(results, 'legacy', 'getNavMenu', () => client.legacy.getNavMenu());
    await runCheck(results, 'legacy', 'getQuickMenu', () => client.legacy.getQuickMenu());
    await runCheck(results, 'legacy', 'getFilterMenu', () =>
      client.legacy.getFilterMenu({
        orgSubClasses: '1,2,3',
        countryId: resolvedCountryId,
        regionId: resolvedRegionId,
        chapterId: resolvedChapterId,
        url: '/web/secure/reportsHome',
      }),
    );
    await runCheck(results, 'legacy', 'getMessageNav', () => client.legacy.getMessageNav());
    await runCheck(results, 'legacy', 'listInboxMessages', () => client.legacy.listInboxMessages());
    await runCheck(results, 'legacy', 'listSentMessages', () => client.legacy.listSentMessages());
    await runCheck(results, 'legacy', 'listUnreadMessages', () => client.legacy.listUnreadMessages());
    await runCheck(results, 'legacy', 'listUpcomingEvents', () => client.legacy.listUpcomingEvents());
    await runCheck(results, 'legacy', 'listUpcomingEventNotifications', () => client.legacy.listUpcomingEventNotifications(31));
    await runCheck(results, 'legacy', 'getNotifications', () => client.legacy.getNotifications());
    if (resolvedRegionId) {
      await runCheck(results, 'legacy', 'getCategoryTree', () => client.legacy.getCategoryTree(resolvedRegionId));
    } else {
      recordSkip(results, 'legacy', 'getCategoryTree', 'regionId unavailable');
    }
    await runCheck(results, 'legacy', 'getChapterNews', () => client.legacy.getChapterNews());
    await runCheck(results, 'legacy', 'checkTranslator', () => client.legacy.checkTranslator());
    await runCheck(results, 'legacy', 'getBuildDetails', () => client.legacy.getBuildDetails());
    await runCheck(results, 'legacy', 'keepalive', () => client.legacy.keepalive());

    // 6. Reports module: action menus + all 24 chapter reports + all 6 personal member-module reports
    await runCheck(results, 'reports', 'getReportsActionMenu', () =>
      client.reports.getReportsActionMenu({ countryId: resolvedCountryId, regionId: resolvedRegionId, chapterId: resolvedChapterId }),
    );
    await runCheck(results, 'reports', 'getOperationsActionMenu', () =>
      client.reports.getOperationsActionMenu({ countryId: resolvedCountryId, regionId: resolvedRegionId, chapterId: resolvedChapterId }),
    );

    if (resolvedChapterId) {
      await runCheck(results, 'reports', 'getChapterRoster', () => client.reports.getChapterRoster({ chapterId: resolvedChapterId }), summarizeReport);
      await runCheck(results, 'reports', 'getSummaryPalms', () => client.reports.getSummaryPalms({ chapterId: resolvedChapterId, startDate, endDate, showDroppedMembers: false }), summarizeReport);

      const personalVpForm = await client.legacyTransport.getHtml('/web/secure/reportsChapterPersonalVPForm', {
        query: {
          reportId: 'reportsChapterPersonalVP',
          countryId: resolvedCountryId,
          regionId: resolvedRegionId,
          chapterId: resolvedChapterId,
        },
      }).catch(() => '');
      const encryptedChapterId = extractEncryptedChapterId(personalVpForm);
      const encryptedMembershipId = extractEncryptedMembershipId(personalVpForm);
      if (encryptedChapterId && encryptedMembershipId) {
        await runCheck(results, 'reports', 'getPersonalPalms', () =>
          client.reports.getPersonalPalms({ chapterId: encryptedChapterId, membershipId: encryptedMembershipId, startDate, endDate }),
        summarizeReport);
      } else {
        const missing = [
          !encryptedChapterId && 'encrypted chapter param',
          !encryptedMembershipId && 'encrypted membership param',
        ].filter(Boolean).join(' and ');
        recordSkip(results, 'reports', 'getPersonalPalms', `${missing} unavailable`);
      }

      await runCheck(results, 'reports', 'getPalmsAttendance', () => client.reports.getPalmsAttendance({ chapterId: resolvedChapterId, startDate: startDate30, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getAbsenceReport', () => client.reports.getAbsenceReport({ chapterId: resolvedChapterId, startDate, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getClassificationsNotInChapter', () => client.reports.getClassificationsNotInChapter({ chapterId: resolvedChapterId, regionId: resolvedRegionId }), summarizeReport);
      await runCheck(results, 'reports', 'getVpReport', () => client.reports.getVpReport({ chapterId: resolvedChapterId, month: prevMonth, year: prevYear }), summarizeReport);
      await runCheck(results, 'reports', 'getCumulativeVpReport', () => client.reports.getCumulativeVpReport({ chapterId: resolvedChapterId, fromMonth, fromYear, toMonth: prevMonth, toYear: prevYear }), summarizeReport);
      await runCheck(results, 'reports', 'getChapterTrafficLights', () => client.reports.getChapterTrafficLights({ regionId: resolvedRegionId, chapterId: resolvedChapterId, month: prevMonth, year: prevYear }), summarizeReport);
      await runCheck(results, 'reports', 'getChapterVisitorReport', () => client.reports.getChapterVisitorReport({ chapterId: resolvedChapterId, startDate, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getVisitorRegistrationReport', () => client.reports.getVisitorRegistrationReport({ chapterId: resolvedChapterId, startDate, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getVisitorNotAttendedReport', () => client.reports.getVisitorNotAttendedReport({ chapterId: resolvedChapterId, startDate, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getMembershipDuesReport', () => client.reports.getMembershipDuesReport({ chapterId: resolvedChapterId, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getMeetingNotesReport', () => client.reports.getMeetingNotesReport({ chapterId: resolvedChapterId }), summarizeReport);

      const trainingForm = await client.legacyTransport.getHtml('/web/secure/reportsChapterMemberTrainingForm', {
        query: { countryId: resolvedCountryId, regionId: resolvedRegionId, chapterId: resolvedChapterId },
      }).catch(() => '');
      const firstEventTypeId = extractFirstEventTypeId(trainingForm);
      if (firstEventTypeId) {
        await runCheck(results, 'reports', 'getMemberTrainingReport', () =>
          client.reports.getMemberTrainingReport({ eventTypeIds: [firstEventTypeId], chapterId: resolvedChapterId, startDate, endDate, showNotAttendedOnly: false }),
        summarizeReport);
      } else {
        recordSkip(results, 'reports', 'getMemberTrainingReport', 'eventTypeId unavailable');
      }

      if (resolvedChapterName && resolvedRegionName && resolvedCountryName) {
        await runCheck(results, 'reports', 'getLengthOfMembershipReport', () =>
          client.reports.getLengthOfMembershipReport({
            chapterId: resolvedChapterId,
            chapterName: resolvedChapterName,
            regionName: resolvedRegionName,
            countryName: resolvedCountryName,
          }),
        summarizeReport);
      } else {
        recordSkip(results, 'reports', 'getLengthOfMembershipReport', 'org heading names unavailable');
      }

      await runCheck(results, 'reports', 'getSponsorReport', () => client.reports.getSponsorReport({ chapterId: resolvedChapterId, startDate, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getRegionalLeadershipReport', () => client.reports.getRegionalLeadershipReport({ regionId: resolvedRegionId, chapterId: resolvedChapterId }), summarizeReport);
      await runCheck(results, 'reports', 'getSpeakerReport', () => client.reports.getSpeakerReport({ regionId: resolvedRegionId, chapterId: resolvedChapterId, startDate, endDate }), summarizeReport);
      await runCheck(results, 'reports', 'getMemberDetailsReport', () => client.reports.getMemberDetailsReport({ countryId: resolvedCountryId, regionId: resolvedRegionId, chapterId: resolvedChapterId }), summarizeReport);

      if (memberId) {
        await runCheck(results, 'reports', 'getMemberBioReport', () => client.reports.getMemberBioReport({ membershipId: String(memberId), regionName: resolvedRegionName }), summarizeReport);
        await runCheck(results, 'reports', 'getMemberCommercialReport', () => client.reports.getMemberCommercialReport({ membershipId: String(memberId), regionName: resolvedRegionName }), summarizeReport);
        await runCheck(results, 'reports', 'getMemberGainsReport', () => client.reports.getMemberGainsReport({ membershipId: String(memberId), regionName: resolvedRegionName }), summarizeReport);
        await runCheck(results, 'reports', 'getMemberTopsReport', () => client.reports.getMemberTopsReport({ membershipId: String(memberId), regionName: resolvedRegionName }), summarizeReport);
      } else {
        for (const name of ['getMemberBioReport', 'getMemberCommercialReport', 'getMemberGainsReport', 'getMemberTopsReport']) {
          recordSkip(results, 'reports', name, 'memberId unavailable');
        }
      }
    } else {
      recordSkip(results, 'reports', 'chapter-reports', 'chapterId unavailable');
    }

    // 6b. Personal member-module reports (all 6)
    if (memberId) {
      await runCheck(results, 'reports.personal', 'getReferralsGivenReport', () =>
        client.reports.getReferralsGivenReport({ membershipId: String(memberId), startDate, endDate, chapterId: resolvedChapterId || '-1' }),
      summarizeReport);
      await runCheck(results, 'reports.personal', 'getTyfcbGivenReport', () =>
        client.reports.getTyfcbGivenReport({ membershipId: String(memberId), startDate, endDate, chapterId: resolvedChapterId || '-1' }),
      summarizeReport);
      await runCheck(results, 'reports.personal', 'getOneToOneReport', () =>
        client.reports.getOneToOneReport({ membershipId: String(memberId), startDate, endDate, chapterId: resolvedChapterId || '-1' }),
      summarizeReport);
      await runCheck(results, 'reports.personal', 'getCeuReport', () =>
        client.reports.getCeuReport({ membershipId: String(memberId), startDate, endDate, chapterId: resolvedChapterId || '-1' }),
      summarizeReport);
      await runCheck(results, 'reports.personal', 'getReferralTrackingSheetReport', () =>
        client.reports.getReferralTrackingSheetReport({
          membershipId: String(memberId),
          startDate,
          endDate,
          countryId: resolvedCountryId || '-1',
          regionId: resolvedRegionId || '-1',
          chapterId: resolvedChapterId || '-1',
        }),
      summarizeReport);
      await runCheck(results, 'reports.personal', 'getPersonalMeetingActivitySheetReport', () =>
        client.reports.getPersonalMeetingActivitySheetReport({ membershipId: String(memberId), startDate: startDate30, endDate }),
      summarizeReport);
    } else {
      recordSkip(results, 'reports.personal', 'personal-reports', 'memberId unavailable');
    }

    // 7. Social module (read-only)
    if (portalReady.groups) {
      await runCheck(results, 'social.groups', 'getGroupTypes', () => client.social.groups.getGroupTypes());
      await runCheck(results, 'social.groups', 'getAccessTypes', () => client.social.groups.getAccessTypes());
      await runCheck(results, 'social.groups', 'getLanguages', () => client.social.groups.getLanguages());
      await runCheck(results, 'social.groups', 'getRemainingGroups', () => client.social.groups.getRemainingGroups());
      const groupSearch = { title_desciption: '', topics: '', creator: '', page: 0, no_of_records: 5, sort_by: '', keywords: '' };
      const allGroups = await runCheck(results, 'social.groups', 'listAllGroups', () => client.social.groups.listAllGroups(groupSearch));
      await runCheck(results, 'social.groups', 'listMyGroups', () => client.social.groups.listMyGroups(groupSearch));
      if (userId) {
        await runCheck(results, 'social.groups', 'listUserGroups', () =>
          client.social.groups.listUserGroups(userId, { pageNumber: 0, pageSize: 5 }),
        );
      }
      const firstGroupId = allGroups?.content?.groups?.[0]?.id;
      if (firstGroupId) {
        await runCheck(results, 'social.groups', 'getGroupDetails', () => client.social.groups.getGroupDetails(firstGroupId));
        await runCheck(results, 'social.groups', 'getGroupUserData', () => client.social.groups.getGroupUserData(firstGroupId));
        await runCheck(results, 'social.groups', 'listParticipants', () => client.social.groups.listParticipants(firstGroupId, { page: 0, no_of_records: 5 }));
        const topics = await runCheck(results, 'social.groups', 'listTopics', () =>
          client.social.groups.listTopics(firstGroupId, { page: 0, no_of_records: 5, sort_by: '', topic_keyword_search: '', topic_id: null }),
        );
        const topicList = topics?.content?.topics ?? [];
        const firstTopicId = topicList[0]?.topic_id;
        if (firstTopicId) {
          const editableTopic = topicList.find(t => t.is_edit === true);
          if (editableTopic?.topic_id) {
            await runCheck(results, 'social.groups', 'getTopic', () => client.social.groups.getTopic(editableTopic.topic_id));
          } else {
            recordSkip(results, 'social.groups', 'getTopic', 'no editable topic (is_edit === true) in sample');
          }
          await runCheck(results, 'social.groups', 'listComments', () => client.social.groups.listComments(firstTopicId, { page: 0, no_of_records: 5 }));
        }
      }
    } else {
      recordSkip(results, 'social.groups', 'all', 'groups portal not authenticated');
    }

    if (portalReady.connections) {
      await runCheck(results, 'social.connections', 'getConnectionCount', () => client.social.connections.getConnectionCount());
      await runCheck(results, 'social.connections', 'listMyConnections', () => client.social.connections.listMyConnections({ pageNumber: 0, pageSize: 5 }));
      if (userId) {
        await runCheck(results, 'social.connections', 'listUserConnections', () => client.social.connections.listUserConnections(userId, { pageNumber: 0, pageSize: 5 }));
      }
      await runCheck(results, 'social.connections', 'listSentRequests', () => client.social.connections.listSentRequests());
      await runCheck(results, 'social.connections', 'listReceivedRequests', () => client.social.connections.listReceivedRequests());
      await runCheck(results, 'social.connections', 'searchMembers', () => client.social.connections.searchMembers('Smith'));
    } else {
      recordSkip(results, 'social.connections', 'all', 'connections portal not authenticated');
    }

    if (portalReady.testimonials) {
      await runCheck(results, 'social.testimonials', 'getTestimonialCounts', () => client.social.testimonials.getTestimonialCounts());
      await runCheck(results, 'social.testimonials', 'listMyTestimonials', () => client.social.testimonials.listMyTestimonials({ pageNumber: 0, pageSize: 5, filterBy: '' }));
      if (userId) {
        await runCheck(results, 'social.testimonials', 'listReceivedByUser', () => client.social.testimonials.listReceivedByUser(userId, { pageNumber: 0, pageSize: 5, filterBy: '' }));
      }
      await runCheck(results, 'social.testimonials', 'listGivenTestimonials', () => client.social.testimonials.listGivenTestimonials({ pageNumber: 0, pageSize: 5 }));
      await runCheck(results, 'social.testimonials', 'listPendingTestimonials', () => client.social.testimonials.listPendingTestimonials({ pageNumber: 0, pageSize: 5 }));
    } else {
      recordSkip(results, 'social.testimonials', 'all', 'testimonials portal not authenticated');
    }

    // 8. Visitors module (read-only)
    if (portalReady.visitor) {
      await runCheck(results, 'visitors', 'getPortalProfile', () => client.visitors.getPortalProfile());
      await runCheck(results, 'visitors', 'getMemberProfile', () => client.visitors.getMemberProfile());
      await runCheck(results, 'visitors', 'listTitles', () => client.visitors.listTitles());
      await runCheck(results, 'visitors', 'listLanguages', () => client.visitors.listLanguages());
      await runCheck(results, 'visitors', 'listReferenceCountries', () => client.visitors.listReferenceCountries());
      await runCheck(results, 'visitors', 'listVisitorSubtypes', () => client.visitors.listVisitorSubtypes());
      if (resolvedCountryId) {
        await runCheck(results, 'visitors', 'getCategories', () => client.visitors.getCategories(resolvedCountryId, 'en_US'));
      }
      if (resolvedChapterId) {
        await runCheck(results, 'visitors', 'getChapterDetail', () => client.visitors.getChapterDetail(resolvedChapterId));
        await runCheck(results, 'visitors', 'getInvitedBy', () => client.visitors.getInvitedBy(resolvedChapterId));
        await runCheck(results, 'visitors', 'getMenuAccessForChapter', () => client.visitors.getMenuAccessForChapter(resolvedChapterId));
        await runCheck(results, 'visitors', 'getMeetingFormat', () => client.visitors.getMeetingFormat(resolvedChapterId, { month: prevMonth, year: prevYear, locale: 'en_US' }));
        await runCheck(results, 'visitors', 'getDisallowedDates', () => client.visitors.getDisallowedDates(resolvedChapterId));
      }
    } else {
      recordSkip(results, 'visitors', 'all', 'visitor portal not authenticated');
    }

    // 9. Public module (unauthenticated)
    await runCheck(results, 'public', 'lookupCountry', () => client.public.lookupCountry());
    await runCheck(results, 'public', 'searchProfession', () => client.public.searchProfession('Accountant'), html => ({ byteLength: html.length }));

    // 10. Optional non-mutating validation-error probe on create-only slip endpoints
    if (probeValidationErrors) {
      const idToken = await client.auth.getValidAccessToken('identity');
      const slipCreatePaths = [
        '/member-api/slips/referral',
        '/member-api/slips/TYFCB',
        '/member-api/slips/one2one',
        '/member-api/slips/CEU',
      ];
      for (const apiPath of slipCreatePaths) {
        await runCheck(results, 'probe-validation', `PUT ${apiPath} ({})`, async () => {
          const res = await fetch(`https://api.bniconnectglobal.com${apiPath}`, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: '{}',
            signal: AbortSignal.timeout(25_000),
          });
          const text = await res.text();
          let parsed = null;
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = null;
          }
          const apiErrors = parsed?.error?.apiErrors;
          if (res.status !== 400 || !Array.isArray(apiErrors) || apiErrors.length === 0) {
            throw new BniHttpError(res.status, apiPath, 'PUT', parsed);
          }
          return {
            status: res.status,
            apiErrorCount: apiErrors.length,
            errorCodes: [...new Set(apiErrors.map(e => String(e?.errorCode ?? 'UNKNOWN')))].sort(),
            bodyShape: toShape(parsed),
          };
        }, x => x);
      }
    }
  } finally {
    await client.logout().catch(() => {});
  }

  const passed = results.filter(r => r.status === 'pass').length;
  const skipped = results.filter(r => r.status === 'skip').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const report = {
    generatedAt: new Date().toISOString(),
    probeValidationErrors,
    configuredPortals,
    envOverridePortals,
    totals: { total: results.length, passed, skipped, failed },
    results,
  };

  if (jsonOutPath) {
    const outPath = path.resolve(jsonOutPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  console.log(`\nSummary: ${passed} passed, ${skipped} skipped, ${failed} failed (total ${results.length})`);
  if (failed > 0) process.exitCode = 1;
}

main().catch(err => {
  const details = sanitizeError(err);
  console.error(`Fatal: ${details.errorType}${details.httpStatus ? ` HTTP ${details.httpStatus}` : ''}${details.code ? ` (${details.code})` : ''}`);
  if (!(err instanceof BniHttpError) && !(err instanceof BniSchemaValidationError) && err instanceof Error) {
    // Only print local config/CLI errors (never response bodies or credentials).
    console.error(err.message);
  }
  process.exitCode = 1;
});
