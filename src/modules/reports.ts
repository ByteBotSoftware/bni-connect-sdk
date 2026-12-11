import { load } from 'cheerio/slim';
import type { CheerioAPI } from 'cheerio/slim';
import type { AnyNode } from 'domhandler';
import { z } from 'zod';
import { BniSchemaValidationError } from '../core/errors.js';
import type { LegacyTransport } from '../core/legacy-transport.js';
import { endpoint as resolveEndpoint } from '../core/request.js';
import type { RequestParams } from '../core/request.js';
import { nonEmptyString, strictReportCurrency, strictReportInt, validateWithSchema } from '../core/validation.js';

const secure = '/web/secure/';
const viewerPath = secure + 'secureWebReport';
const webReportPath = secure + 'WebReport';
const memberDetailsPath = secure + 'reportsChapterMemberDetailsForm';

export const ActionMenuHelpLinkSchema = z.object({
  origin: z.string(),
  path: z.string(),
  queryKeys: z.array(z.string()),
  hash: z.string(),
});

export const ActionMenuNodeSchema = z.object({
  text: z.string(),
  name: z.string().nullable(),
  link: z.string(),
  altLink: z.string().nullable(),
  // The capture records a URL projection, while the browser receives the URL string.
  helpLink: z.union([z.string(), ActionMenuHelpLinkSchema]).nullable(),
  cssClass: z.string(),
  tab: z.boolean(),
  hide: z.boolean(),
  displayOrder: z.number().nullable(),
  get sub(): z.ZodArray<typeof ActionMenuNodeSchema> {
    return z.array(ActionMenuNodeSchema);
  },
});

export const ActionMenuResponseSchema = z.object({ menuJsonVO: z.array(ActionMenuNodeSchema) });
export type ActionMenuResponse = z.infer<typeof ActionMenuResponseSchema>;
export type ActionMenuNode = z.infer<typeof ActionMenuNodeSchema>;

const reportDecimal = strictReportInt.or(z.string()
  .regex(/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)\.\d+$/)
  .transform(value => Number(value.replaceAll(',', '')))
  .pipe(z.number()));
const sortFields = { sortFirst: z.string(), sortLast: z.string() };
const palmsMetrics = {
  rgi: strictReportInt, rgo: strictReportInt, rri: strictReportInt, rro: strictReportInt,
  v: strictReportInt, oneToOne: strictReportInt, tyfcb: strictReportCurrency, ceu: reportDecimal,
};

export const ChapterRosterRowSchema = z.strictObject({
  memberName: nonEmptyString,
  classification: z.string(),
  companyName: z.string(),
  phone: z.string(),
  dataLast90Days: z.string(),
  ...sortFields,
  g: strictReportInt,
  r: strictReportInt,
  v: strictReportInt,
  col121: strictReportInt,
  l: strictReportInt,
  abs: strictReportInt,
});
export const RosterLeadershipRowSchema = z.strictObject({
  officers: z.string(),
  regionalLeadership: z.string(),
});
export const SummaryPalmsRowSchema = z.strictObject({
  memberName: nonEmptyString,
  p: strictReportInt, a: strictReportInt, l: strictReportInt, m: strictReportInt, s: strictReportInt,
  ...palmsMetrics,
  ...sortFields,
});
const attendanceCode = z.enum(['', 'P', 'A', 'L', 'M', 'S']);

export const PersonalPalmsRowSchema = z.strictObject({
  meetingDate: nonEmptyString,
  a: strictReportInt.or(attendanceCode),
  ...palmsMetrics,
});
export const PersonalPalmsSponsoredRowSchema = z.strictObject({
  sponsoredName: nonEmptyString,
  sponsoredRegion: nonEmptyString,
  sponsoredChapter: nonEmptyString,
  sponsoredApplicationDate: nonEmptyString,
});
export const PersonalPalmsTrainingRowSchema = z.strictObject({
  trainingDate: nonEmptyString,
  trainingEventName: nonEmptyString,
  trainingEventType: nonEmptyString,
});
export const AbsenceRowSchema = z.strictObject({
  memberName: nonEmptyString,
  a: strictReportInt, m: strictReportInt, l: strictReportInt, s: strictReportInt,
  ...sortFields,
});
export const ClassificationNotInChapterRowSchema = z.strictObject({
  classification: nonEmptyString,
  chapterCount: strictReportInt,
});

const monthLabel = z.enum(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
const meetingDay = z.string().regex(/^(?:0[1-9]|[12]\d|3[01])$/);

export const PalmsAttendanceMonthSchema = z.strictObject({ month: monthLabel, days: z.array(meetingDay).min(1) });
export const PalmsAttendanceMemberSchema = z.strictObject({
  memberName: nonEmptyString,
  ...sortFields,
  attendance: z.array(z.array(attendanceCode)),
});

export const PersonalReferralGivenRowSchema = z.strictObject({
  date: z.string(),
  to: z.string(),
  referral: z.string(),
  insideOutside: z.string(),
  status: z.string(),
  phoneNumber: z.string(),
  email: z.string(),
  comments: z.string(),
  referralTemp: z.string(),
  trackingSheetStatus: z.string(),
  palmsStatus: z.string(),
});
export const PersonalTyfcbGivenRowSchema = z.strictObject({
  date: z.string(),
  thankYouTo: z.string(),
  amount: z.string(),
  businessType: z.string(),
  referralTier: z.string(),
  comments: z.string(),
  palmsStatus: z.string(),
});
export const PersonalOneToOneRowSchema = z.strictObject({
  date: z.string(),
  metWith: z.string(),
  initiatedBy: z.string(),
  location: z.string(),
  topics: z.string(),
  palmsStatus: z.string(),
});
export const PersonalCeuRowSchema = z.strictObject({
  date: z.string(),
  courseTitle: z.string(),
  creditsPerCourse: z.string(),
  qtyEarned: z.string(),
  totalCreditsEarned: z.string(),
  palmsStatus: z.string(),
});
export const PersonalReferralTrackingSheetRowSchema = z.strictObject({
  date: z.string(),
  referralName: z.string(),
  referralPhone: z.string(),
  referralEmail: z.string(),
  referredBy: z.string(),
  referrerNotes: z.string(),
  lastUpdated: z.string(),
  status: z.string(),
  tyfcb: z.string(),
  comments: z.string(),
});

export type ChapterRosterRow = z.infer<typeof ChapterRosterRowSchema>;
export type RosterLeadershipRow = z.infer<typeof RosterLeadershipRowSchema>;
export type SummaryPalmsRow = z.infer<typeof SummaryPalmsRowSchema>;
export type PersonalPalmsRow = z.infer<typeof PersonalPalmsRowSchema>;
export type PersonalPalmsSponsoredRow = z.infer<typeof PersonalPalmsSponsoredRowSchema>;
export type PersonalPalmsTrainingRow = z.infer<typeof PersonalPalmsTrainingRowSchema>;
export type AbsenceRow = z.infer<typeof AbsenceRowSchema>;
export type ClassificationNotInChapterRow = z.infer<typeof ClassificationNotInChapterRowSchema>;
export type PalmsAttendanceMonth = z.infer<typeof PalmsAttendanceMonthSchema>;
export type PalmsAttendanceMember = z.infer<typeof PalmsAttendanceMemberSchema>;
export type PersonalReferralGivenRow = z.infer<typeof PersonalReferralGivenRowSchema>;
export type PersonalTyfcbGivenRow = z.infer<typeof PersonalTyfcbGivenRowSchema>;
export type PersonalOneToOneRow = z.infer<typeof PersonalOneToOneRowSchema>;
export type PersonalCeuRow = z.infer<typeof PersonalCeuRowSchema>;
export type PersonalReferralTrackingSheetRow = z.infer<typeof PersonalReferralTrackingSheetRowSchema>;

type ReportId = string | number;

export interface ChapterReportParams { chapterId: ReportId }
export interface DatedChapterReportParams extends ChapterReportParams {
  /** Inclusive dates in MM/DD/YYYY format. */
  startDate: string;
  endDate: string;
}
export interface ChapterRegionReportParams extends ChapterReportParams { regionId: ReportId }
export interface ActionMenuParams extends ChapterRegionReportParams { countryId: ReportId }
export interface SummaryPalmsParams extends DatedChapterReportParams { showDroppedMembers?: boolean }
/**
 * `chapterId` and `membershipId` are the URL-decoded encrypted tokens from
 * `/web/secure/reportsChapterPersonalVPForm` (`#encryptChapterIdParam` and `#membershipIdMemberPersonalVP`).
 */
export interface PersonalPalmsParams extends DatedChapterReportParams {
  /** URL-decoded encrypted chapter token from `#encryptChapterIdParam`. */
  chapterId: string;
  /** URL-decoded encrypted membership token from `#membershipIdMemberPersonalVP`. */
  membershipId: ReportId;
}
export interface ReportMonth { month: string; year: string }
export interface VpReportParams extends ChapterReportParams, ReportMonth {}
export interface ChapterTrafficLightsParams extends ChapterRegionReportParams, ReportMonth {}
export interface CumulativeVpReportParams extends ChapterReportParams {
  fromMonth: string;
  fromYear: string;
  toMonth: string;
  toYear: string;
}
export interface ChapterVisitorReportParams extends DatedChapterReportParams {
  category: ReportId;
  firstName?: string;
  lastName?: string;
}
export interface MemberTrainingReportParams extends DatedChapterReportParams {
  eventTypeIds: readonly ReportId[] | string;
  showNotAttendedOnly?: boolean;
}
export interface MembershipDuesReportParams extends ChapterReportParams { endDate: string }
export interface LengthOfMembershipReportParams extends ChapterReportParams {
  chapterName: string;
  regionName: string;
  countryName: string;
}
export interface SpeakerReportParams extends DatedChapterReportParams, ChapterRegionReportParams {
  /** Supply the selected chapter IDs when chapterId is -1 (All). */
  chapterIds?: readonly ReportId[];
}
export interface MemberSubReportParams {
  membershipId: ReportId;
  /** Member Details appends the region's display name as IdOrg. */
  regionName?: string;
}
export interface PersonalMemberReportParams {
  membershipId: ReportId;
  /** Inclusive dates in MM/DD/YYYY format. */
  startDate: string;
  endDate: string;
  chapterId?: ReportId;
}
export interface PersonalReferralsGivenReportParams extends PersonalMemberReportParams {
  ignoreReportHeadingLocation?: boolean;
}
export interface PersonalReferralTrackingSheetReportParams extends PersonalMemberReportParams {
  countryId?: ReportId;
  regionId?: ReportId;
}
export interface PersonalMeetingActivitySheetReportParams {
  membershipId: ReportId;
  /** Inclusive dates in MM/DD/YYYY format. */
  startDate: string;
  endDate: string;
  layoutType?: 'table' | 'slip';
  showExport?: 'Y' | 'N';
}

export interface ReportXls {
  bytes: Uint8Array;
  contentType: string;
  contentDisposition: string | null;
}

export interface ReportExportLinks {
  export?: string;
  exportWithoutHeaders?: string;
}

export interface ReportSortLink {
  url: string;
  label: string;
  orderby: string | null;
  direction: string | null;
}

export interface ReportTable {
  id: string | null;
  headers: string[];
  rows: string[][];
}

export interface ReportExports {
  exportLinks: ReportExportLinks;
  exportXls(options?: { withoutHeaders?: boolean }): Promise<ReportXls>;
}

export interface ReportSortTarget {
  orderby?: string;
  direction?: string;
  label?: string;
  url?: string;
}

export interface ReportSortControls {
  sortLinks: ReportSortLink[];
  sortBy(target: string | ReportSortTarget): Promise<string>;
}

export interface RawReport extends ReportExports, ReportSortControls {
  html: string;
  tables: ReportTable[];
}

export interface PersonalTypedReport<T> extends ReportExports, ReportSortControls {
  rows: T[];
}
export type PersonalReferralsGivenReport = PersonalTypedReport<PersonalReferralGivenRow>;
export type PersonalTyfcbGivenReport = PersonalTypedReport<PersonalTyfcbGivenRow>;
export type PersonalOneToOneReport = PersonalTypedReport<PersonalOneToOneRow>;
export type PersonalCeuReport = PersonalTypedReport<PersonalCeuRow>;
export type PersonalReferralTrackingSheetReport = PersonalTypedReport<PersonalReferralTrackingSheetRow>;

export interface ChapterRosterReport extends ReportExports {
  officers: string[];
  regionalLeadership: string[];
  members: ChapterRosterRow[];
}
export interface SummaryPalmsReport extends ReportExports { rows: SummaryPalmsRow[] }
export interface PersonalPalmsReport extends ReportExports {
  rows: PersonalPalmsRow[];
  sponsoredMembers: PersonalPalmsSponsoredRow[];
  trainings: PersonalPalmsTrainingRow[];
}
export interface PalmsAttendanceReport extends ReportExports {
  months: PalmsAttendanceMonth[];
  members: PalmsAttendanceMember[];
}
export interface AbsenceReport extends ReportExports { rows: AbsenceRow[] }
export interface ClassificationsNotInChapterReport extends ReportExports { rows: ClassificationNotInChapterRow[] }

const rosterHeaders = {
  memberName: 'Member Name', classification: 'Classification', companyName: 'Company Name', phone: 'Phone',
  dataLast90Days: 'Data shows last 90 days', sortFirst: 'Sort First', sortLast: 'Sort Last',
  g: 'G', r: 'R', v: 'V', col121: '121', l: 'L', abs: 'Abs',
};
const leadershipHeaders = { officers: 'Officers', regionalLeadership: 'Regional Leadership' };
const palmsMetricHeaders = {
  rgi: 'RGI', rgo: 'RGO', rri: 'RRI', rro: 'RRO', v: 'V', oneToOne: '1-2-1', tyfcb: 'TYFCB', ceu: 'CEU',
};
const summaryHeaders = {
  memberName: 'Member Name', p: 'P', a: 'A', l: 'L', m: 'M', s: 'S',
  ...palmsMetricHeaders, sortFirst: 'Sort First', sortLast: 'Sort Last',
};
const personalHeaders = { meetingDate: 'Meeting Date', a: 'A', ...palmsMetricHeaders };
const sponsoredHeaders = {
  sponsoredName: 'Name of Sponsored Member', sponsoredRegion: 'Region of Sponsored Member',
  sponsoredChapter: 'Chapter of Sponsored Member', sponsoredApplicationDate: 'Application Date of Sponsored Member',
};
const trainingHeaders = {
  trainingDate: 'Date of Event Attended', trainingEventName: 'Event Name', trainingEventType: 'Event Type',
};
const attendanceHeaders = { memberName: 'Member Name', sortFirst: 'Sort First', sortLast: 'Sort Last' };
const absenceHeaders = {
  memberName: 'Member Name', a: 'A', m: 'M', l: 'L', s: 'S', sortFirst: 'Sort First', sortLast: 'Sort Last',
};
const classificationHeaders = {
  classification: "Classifications your chapter doesn't have",
  chapterCount: 'Number of chapters that have this classification',
};
const personalReferralsGivenHeaders = {
  date: 'Date',
  to: 'To',
  referral: 'Referral',
  insideOutside: 'Inside/Outside',
  status: 'Status',
  phoneNumber: 'Phone Number',
  email: 'Email',
  comments: 'Comments',
  referralTemp: 'Referral Temp',
  trackingSheetStatus: 'Tracking Sheet Status',
  palmsStatus: 'PALMS Status',
};
const personalTyfcbGivenHeaders = {
  date: 'Date',
  thankYouTo: 'Thank you to',
  amount: 'Amount',
  businessType: 'New/Repeat Business',
  referralTier: 'Tier 1 (inside) referral, Tier 2 (outside) referral, Tier 3+ referral',
  comments: 'Comments',
  palmsStatus: 'PALMS Status',
};
const personalOneToOneHeaders = {
  date: 'Date',
  metWith: 'Met with',
  initiatedBy: 'Initiated by',
  location: 'Location',
  topics: 'Topics',
  palmsStatus: 'PALMS Status',
};
const personalCeuHeaders = {
  date: 'Date',
  courseTitle: 'Course Title',
  creditsPerCourse: 'Credits per Course',
  qtyEarned: 'Qty Earned',
  totalCreditsEarned: 'Total Credits Earned',
  palmsStatus: 'PALMS Status',
};
const personalReferralTrackingSheetHeaders = {
  date: 'Date',
  referralName: 'Referral Name',
  referralPhone: 'Referral Phone',
  referralEmail: 'Referral Email',
  referredBy: 'Referred By',
  referrerNotes: 'Referrer Notes',
  lastUpdated: 'Last Updated',
  status: 'Status',
  tyfcb: 'TYFCB',
  comments: 'Comments',
};

const safeHeaders = new Set([
  ...[rosterHeaders, leadershipHeaders, summaryHeaders, personalHeaders, sponsoredHeaders, trainingHeaders,
    attendanceHeaders, absenceHeaders, classificationHeaders, personalReferralsGivenHeaders,
    personalTyfcbGivenHeaders, personalOneToOneHeaders, personalCeuHeaders,
    personalReferralTrackingSheetHeaders].flatMap(headers => Object.values(headers)),
  ...monthLabel.options, 'Training Information',
]);

function normalizeText(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function tableRows($: CheerioAPI, table: AnyNode): AnyNode[] {
  return $(table).find('tr').filter((_, row) => $(row).closest('table').get(0) === table).toArray();
}

function readHeaders($: CheerioAPI, table: AnyNode): string[] {
  return tableRows($, table).flatMap(row =>
    $(row).children('th').toArray().map(cell => normalizeText($(cell).text())).filter(Boolean));
}

function tableError(endpoint: string, table: string, path: string, message: string): never {
  throw new BniSchemaValidationError(endpoint, [
    { path, message, code: 'custom' },
    { path: 'table', message: table, code: 'custom' },
  ], 'html');
}

function safeHeader(header: string): string {
  if (safeHeaders.has(header) || meetingDay.safeParse(header).success ||
      /^Number of Members Sponsored: \d+$/u.test(header)) return header;
  return '<unrecognized header>';
}

function requireHeaders(
  actual: readonly string[], expected: readonly string[], endpoint: string, table: string, strict: boolean,
): void {
  if (strict && (actual.length !== expected.length || expected.some((header, index) => actual[index] !== header))) {
    tableError(endpoint, table, 'table.headers',
      `Expected headers ${JSON.stringify(expected)} but got ${JSON.stringify(actual.map(safeHeader))}`);
  }
}

/** Check normalized, table-local th labels in wire order, including the sort helpers. */
export function assertTableHeaders(
  $: CheerioAPI, tableSelector: string, expectedHeaders: readonly string[], endpoint: string, strict: boolean,
): string[] {
  const table = $(tableSelector).first().get(0);
  const actual = table ? readHeaders($, table) : [];
  if (!table && strict && !expectedHeaders.length) {
    tableError(endpoint, tableSelector, 'table.headers', 'Expected table with headers [] but got no table');
  }
  requireHeaders(actual, expectedHeaders, endpoint, tableSelector, strict);
  return actual;
}

interface DataRow {
  cells: string[];
  spansColumns: boolean;
}

function dataRows($: CheerioAPI, table: AnyNode, firstColspan = 1): DataRow[] {
  return tableRows($, table).flatMap(row => {
    const rowElement = $(row);
    if (rowElement.children('th').toArray().some(cell => normalizeText($(cell).text()))) return [];
    if (!rowElement.children('td').length) return [];
    const cells = rowElement.children('td, th').toArray();
    const values = cells.map(cell => normalizeText($(cell).text()));
    if (cells.some(cell => $(cell).find('table').length) &&
        cells.every((cell, index) => $(cell).find('table').length || !values[index])) return [];
    const colspans = cells.map(cell => Number($(cell).attr('colspan') ?? 1));
    const hasRowspan = cells.some(cell => Number($(cell).attr('rowspan') ?? 1) !== 1);
    if (values.every(value => value === '') && (hasRowspan || colspans.some(span => span !== 1))) return [];
    return [{
      cells: values,
      spansColumns: hasRowspan || colspans.some((span, index) => span !== (index === 0 ? firstColspan : 1)),
    }];
  });
}

function projectRows<T>(
  data: DataRow[], headers: readonly string[], mapping: Record<string, string>, schema: z.ZodType<T>,
  endpoint: string, table: string, defaults: Record<string, string> = {},
): T[] {
  const columns = Object.entries(mapping).map(([field, label]) => [field, headers.indexOf(label)] as const);
  const rows = data.map(({ cells, spansColumns }, index) => {
    if (cells.length !== headers.length) {
      tableError(endpoint, table, `table.rows.${index}`, `Expected ${headers.length} cells but got ${cells.length}`);
    }
    if (spansColumns) {
      tableError(endpoint, table, `table.rows.${index}`, 'Unexpected row or column span');
    }
    return { ...defaults, ...Object.fromEntries(columns.map(([field, column]) => [field, cells[column]])) };
  });
  return validateRows(schema, rows, endpoint, table);
}

function validateRows<T>(schema: z.ZodType<T>, rows: unknown[], endpoint: string, table: string): T[] {
  try {
    return validateWithSchema(z.array(schema), rows, endpoint);
  } catch (error) {
    if (!(error instanceof BniSchemaValidationError)) throw error;
    throw new BniSchemaValidationError(endpoint, [
      ...error.issues.map(issue => ({ ...issue, path: `table.rows.${issue.path}` })),
      { path: 'table', message: table, code: 'custom' },
    ], error.receivedType);
  }
}

function readRows<T>(
  $: CheerioAPI, selector: string, mapping: Record<string, string>, schema: z.ZodType<T>,
  endpoint: string, strict: boolean,
): T[] {
  const headers = assertTableHeaders($, selector, Object.values(mapping), endpoint, strict);
  const table = $(selector).first().get(0);
  return table ? projectRows(dataRows($, table), headers, mapping, schema, endpoint, selector) : [];
}

function findTableByHeaders($: CheerioAPI, expected: readonly string[]): { table?: AnyNode; label: string } {
  const tables = $('table').toArray();
  const exact = tables.find(table => {
    const headers = readHeaders($, table);
    return headers.length === expected.length && expected.every((header, index) => headers[index] === header);
  });
  if (exact) {
    const id = $(exact).attr('id');
    return { table: exact, label: id ? `#${id}` : 'table' };
  }
  const expectedSet = new Set(expected);
  const partial = tables.find(table => readHeaders($, table).some(header => expectedSet.has(header)));
  const fallback = partial ?? tables.find(table => readHeaders($, table).length > 0);
  const id = fallback ? $(fallback).attr('id') : undefined;
  return { table: fallback, label: id ? `#${id}` : 'table' };
}

function personalDataRows($: CheerioAPI, table: AnyNode, expectedColumns: number): DataRow[] {
  return tableRows($, table).flatMap(row => {
    const rowElement = $(row);
    if (rowElement.closest('tfoot').closest('table').get(0) === table) return [];
    if (rowElement.children('th').toArray().some(cell => normalizeText($(cell).text()))) return [];
    if (!rowElement.children('td').length) return [];
    const cells = rowElement.children('td, th').toArray();
    const values = cells.map(cell => normalizeText($(cell).text()));
    if (cells.some(cell => $(cell).find('table').length) &&
        cells.every((cell, index) => $(cell).find('table').length || !values[index])) return [];
    if (values.every(value => value === '')) return [];
    const colspans = cells.map(cell => Number($(cell).attr('colspan') ?? 1));
    const hasRowspan = cells.some(cell => Number($(cell).attr('rowspan') ?? 1) !== 1);
    const totalColspan = colspans.reduce((sum, span) => sum + span, 0);
    if (cells.length === 1 && totalColspan >= expectedColumns) return [];
    const hasColspan = colspans.some(span => span !== 1);
    if (hasColspan && !hasRowspan && totalColspan === expectedColumns) {
      const firstNonEmpty = values.find(Boolean) ?? '';
      if (/^(?:total|grand\s+total|subtotal)\b/iu.test(firstNonEmpty)) return [];
    }
    return [{ cells: values, spansColumns: hasRowspan || hasColspan }];
  });
}

function readPersonalModuleRows<T>(
  $: CheerioAPI, mapping: Record<string, string>, schema: z.ZodType<T>,
  endpoint: string, strict: boolean,
): T[] {
  const expected = Object.values(mapping);
  const { table, label } = findTableByHeaders($, expected);
  const headers = table ? readHeaders($, table) : [];
  requireHeaders(headers, expected, endpoint, label, strict);
  if (!table) return [];
  return projectRows(personalDataRows($, table, headers.length), headers, mapping, schema, endpoint, label);
}

function readMemberRows<T>(
  $: CheerioAPI, selector: string,
  mapping: Record<string, string> & { memberName: string; sortFirst: string; sortLast: string },
  schema: z.ZodType<T>,
  endpoint: string, strict: boolean,
): T[] {
  const headers = assertTableHeaders($, selector, Object.values(mapping), endpoint, strict);
  const table = $(selector).first().get(0);
  if (!table) return [];

  const rows = tableRows($, table);
  const headerRows = rows.map(row => $(row).children('th')).filter(cells => cells.length);
  const memberHeader = headerRows[0]?.first();
  const sortHeaders = headerRows[1]?.slice(0, 2);
  const groupedName = memberHeader?.attr('colspan') === '2' &&
    normalizeText(memberHeader.text()) === mapping.memberName &&
    normalizeText(sortHeaders?.eq(0).text() ?? '') === mapping.sortFirst &&
    normalizeText(sortHeaders?.eq(1).text() ?? '') === mapping.sortLast;
  const headingOnly = new Set<string>();
  // In the two-row layout the sort controls sit under the member heading.
  // Each body row has a single name cell spanning both sort columns.
  if (groupedName) {
    headingOnly.add(mapping.sortFirst);
    headingOnly.add(mapping.sortLast);
  }
  if (mapping.dataLast90Days && headerRows.some(cells => cells.toArray().some(cell =>
    normalizeText($(cell).text()) === mapping.dataLast90Days && Number($(cell).attr('colspan')) > 1))) {
    headingOnly.add(mapping.dataLast90Days);
  }
  const columns = Object.fromEntries(Object.entries(mapping).filter(([, header]) => !headingOnly.has(header)));
  const defaults = Object.fromEntries(
    Object.entries(mapping).filter(([, header]) => headingOnly.has(header)).map(([field]) => [field, '']),
  );
  return projectRows(dataRows($, table, groupedName ? 2 : 1), headers.filter(header => !headingOnly.has(header)),
    columns, schema, endpoint, selector, defaults);
}

function readPersonalSection<T>(
  $: CheerioAPI, selector: string, title: string | RegExp, mapping: Record<string, string>,
  schema: z.ZodType<T>, endpoint: string, strict: boolean,
): T[] {
  const table = $(selector).first().get(0);
  const [heading, ...headers] = table ? readHeaders($, table) : [];
  const titleMatches = typeof title === 'string' ? heading === title : title.test(heading ?? '');
  const expected = Object.values(mapping);
  if (table && titleMatches) {
    requireHeaders(headers, expected, endpoint, selector, strict);
    return projectRows(dataRows($, table), headers, mapping, schema, endpoint, selector);
  }
  requireHeaders(heading === undefined ? [] : [heading, ...headers],
    [typeof title === 'string' ? title : 'Number of Members Sponsored: <count>', ...expected], endpoint, selector, strict);
  return table ? projectRows(dataRows($, table), headers, mapping, schema, endpoint, selector) : [];
}

function readAttendanceMonth(headers: string[], endpoint: string, table: string): PalmsAttendanceMonth {
  const [month, ...days] = headers;
  if (!PalmsAttendanceMonthSchema.safeParse({ month, days }).success) {
    tableError(endpoint, table, 'table.headers',
      `Expected headers ["Mon","dd",...] but got ${JSON.stringify(headers.map(safeHeader))}`);
  }
  return validateWithSchema(PalmsAttendanceMonthSchema, { month, days }, endpoint);
}

function attendanceCells(data: DataRow, count: number, endpoint: string, table: string, index: number): string[] {
  if (data.spansColumns || data.cells.length !== count) {
    tableError(endpoint, table, `table.rows.${index}`, `Expected ${count} cells but got ${data.cells.length}`);
  }
  return data.cells;
}

function readAttendance($: CheerioAPI, endpoint: string, strict: boolean) {
  const grid = $('#grid_1');
  const selector = '#report_main1';
  if (!grid.length && strict) {
    tableError(endpoint, '#grid_1', 'table.headers', 'Expected attendance grid');
  }
  const table = $(selector).first().get(0);
  const expected = Object.values(attendanceHeaders);
  const headers = table ? readHeaders($, table) : [];
  const memberHeaders = headers.slice(0, expected.length);
  requireHeaders(memberHeaders, expected, endpoint, selector, strict);
  if (!table) return { months: [], members: [] };

  const months: PalmsAttendanceMonth[] = [];
  const columns: string[][][] = [];
  const names = dataRows($, table);
  const daysInline = headers.slice(expected.length);
  let start = 0;
  let offset = expected.length;
  while (start < daysInline.length) {
    let end = start + 1;
    while (end < daysInline.length && !monthLabel.safeParse(daysInline[end]).success) end++;
    const month = readAttendanceMonth(daysInline.slice(start, end), endpoint, selector);
    months.push(month);
    columns.push(names.map(row => row.cells.slice(offset, offset + month.days.length)));
    offset += month.days.length;
    start = end;
  }

  const chunks = $('table[id]').toArray()
    .map(node => ({ node, id: $(node).attr('id') ?? '' }))
    .filter(({ id }) => /^report_main(?:[2-9]|[1-9]\d+)$/u.test(id));
  for (const { node, id } of chunks) {
    const chunkSelector = `#${id}`;
    const month = readAttendanceMonth(readHeaders($, node), endpoint, chunkSelector);
    const rows = dataRows($, node);
    if (rows.length !== names.length) {
      tableError(endpoint, chunkSelector, 'table.rows', `Expected ${names.length} rows but got ${rows.length}`);
    }
    months.push(month);
    columns.push(rows.map((row, index) => attendanceCells(row, month.days.length, endpoint, chunkSelector, index)));
  }

  const memberColumns = Object.entries(attendanceHeaders)
    .map(([field, label]) => [field, memberHeaders.indexOf(label)] as const);
  const rows = names.map((row, index) => {
    const cells = attendanceCells(row, offset, endpoint, selector, index);
    return {
      ...Object.fromEntries(memberColumns.map(([field, column]) => [field, cells[column]])),
      attendance: columns.map(chunk => chunk[index]),
    };
  });
  const members = validateRows(PalmsAttendanceMemberSchema, rows, endpoint, selector);
  return { months, members };
}

function rawTables($: CheerioAPI): ReportTable[] {
  return $('table').toArray().flatMap(table => {
    const id = $(table).attr('id') ?? null;
    const headers = readHeaders($, table);
    const rows = dataRows($, table).map(row => row.cells);
    return id || headers.length || rows.length ? [{ id, headers, rows }] : [];
  });
}

function parseLink(href: string | undefined, base: string): URL | undefined {
  if (!href || !URL.canParse(href, base)) return undefined;
  const url = new URL(href, base);
  return url.username || url.password ? undefined : url;
}

function menuForm({ countryId, regionId, chapterId }: ActionMenuParams) {
  if (String(countryId) === '0') return { countryId: '', regionId: '', chapterId: '' };
  if (String(regionId) === '0') return { countryId, regionId: '', chapterId: '' };
  return { countryId, regionId, chapterId: String(chapterId) === '0' ? '' : chapterId };
}

export class ReportsModule {
  constructor(
    private readonly legacy: LegacyTransport,
    private readonly strict = legacy['config'].strictValidation,
  ) {}

  /** @wire LIVE */
  getReportsActionMenu(params: ActionMenuParams): Promise<ActionMenuResponse> {
    return this.legacy.postFormJson(secure + 'reportsActionMenuJson', menuForm(params), {
      isWrite: false, schema: ActionMenuResponseSchema,
    });
  }

  /** @wire LIVE */
  getOperationsActionMenu(params: ActionMenuParams): Promise<ActionMenuResponse> {
    return this.legacy.postFormJson(secure + 'operationsActionMenuJson', menuForm(params), {
      isWrite: false, schema: ActionMenuResponseSchema,
    });
  }

  async runRawReport(reportPath: string, queryParams: RequestParams = {}): Promise<RawReport> {
    const { $, html, exports, sort } = await this.loadReport(reportPath, queryParams);
    return { html, ...exports, ...sort, tables: rawTables($) };
  }

  exportReportXls(exportUrl: string): Promise<ReportXls> {
    // getBinary drops the headers. Use the same response consumer boundary to keep the download atomic.
    return this.legacy['request']('GET', exportUrl, async response => ({
      bytes: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get('Content-Type') ?? 'application/octet-stream',
      contentDisposition: response.headers.get('Content-Disposition'),
    }));
  }

  sortReport(sortUrl: string): Promise<string> {
    return this.legacy.getHtml(sortUrl);
  }

  /** @wire LIVE */
  async getChapterRoster({ chapterId }: ChapterReportParams): Promise<ChapterRosterReport> {
    const endpoint = secure + 'reportsChapterRoster';
    const { $, exports } = await this.loadReport(endpoint, { IdOrg: chapterId });
    const members = readMemberRows($, '#__bookmark_1', rosterHeaders, ChapterRosterRowSchema, endpoint, this.strict);
    const roleTable = $('table').toArray().find(table =>
      readHeaders($, table).some(header => Object.values(leadershipHeaders).includes(header)));
    const roles = roleTable ? this.readRosterLeadership($, roleTable, endpoint) : { officers: [], regionalLeadership: [] };
    return {
      ...roles,
      members,
      ...exports,
    };
  }

  /** @wire LIVE */
  async getSummaryPalms({
    chapterId, startDate, endDate, showDroppedMembers = false,
  }: SummaryPalmsParams): Promise<SummaryPalmsReport> {
    const endpoint = secure + 'reportsChapterPALMS';
    const { $, exports } = await this.loadReport(endpoint, {
      IdOrg: chapterId, startDate, endDate, ShowDetails: showDroppedMembers, __exports_details: 1,
    });
    const rows = readMemberRows($, '#report_main1', summaryHeaders, SummaryPalmsRowSchema, endpoint, this.strict);
    return { rows, ...exports };
  }

  /** @wire LIVE */
  async getPersonalPalms({
    chapterId, membershipId, startDate, endDate,
  }: PersonalPalmsParams): Promise<PersonalPalmsReport> {
    const endpoint = secure + 'reportsChapterPersonalVP';
    const { $, exports } = await this.loadReport(endpoint, { IdOrg: chapterId, IdMembership: membershipId, startDate, endDate });
    const rows = readRows($, '#report_main1', personalHeaders, PersonalPalmsRowSchema, endpoint, this.strict);
    const sponsoredMembers = readPersonalSection($, '#avoid-print-page-break_1',
      /^Number of Members Sponsored: \d+$/u, sponsoredHeaders, PersonalPalmsSponsoredRowSchema, endpoint, this.strict);
    const trainings = readPersonalSection($, '#avoid-print-page-break_2',
      'Training Information', trainingHeaders, PersonalPalmsTrainingRowSchema, endpoint, this.strict);
    return { rows, sponsoredMembers, trainings, ...exports };
  }

  /** @wire LIVE */
  async getPalmsAttendance({ chapterId, startDate, endDate }: DatedChapterReportParams): Promise<PalmsAttendanceReport> {
    const endpoint = secure + 'reportsChapterPALMSAttendance';
    const { $, exports } = await this.loadReport(endpoint, { IdOrg: chapterId, startDate, endDate });
    return { ...readAttendance($, endpoint, this.strict), ...exports };
  }

  /** @wire LIVE */
  async getAbsenceReport({ chapterId, startDate, endDate }: DatedChapterReportParams): Promise<AbsenceReport> {
    const endpoint = secure + 'reportsChapterCustomAbsenceReport';
    const { $, exports } = await this.loadReport(endpoint, { IdOrg: chapterId, startDate, endDate });
    const rows = readMemberRows($, '#report_main', absenceHeaders, AbsenceRowSchema, endpoint, this.strict);
    return { rows, ...exports };
  }

  /** @wire LIVE */
  async getClassificationsNotInChapter({
    chapterId, regionId,
  }: ChapterRegionReportParams): Promise<ClassificationsNotInChapterReport> {
    const endpoint = secure + 'reportsChapterCategoriesNotInChapter';
    const { $, exports } = await this.loadReport(endpoint, { IdOrg: chapterId, IdRegion: regionId });
    const rows = readRows($, '#__bookmark_1', classificationHeaders, ClassificationNotInChapterRowSchema, endpoint, this.strict);
    return { rows, ...exports };
  }

  /** @wire LIVE */
  getVpReport({ chapterId, month, year }: VpReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterVP', { IdOrg: chapterId, Month: month, Year: year });
  }

  /** @wire LIVE */
  getCumulativeVpReport({ chapterId, fromMonth, fromYear, toMonth, toYear }: CumulativeVpReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterCumulativeVP', {
      IdOrg: chapterId, FromMonth: fromMonth, FromYear: fromYear, ToMonth: toMonth, ToYear: toYear,
    });
  }

  /** @wire LIVE */
  getChapterTrafficLights({ regionId, chapterId, month, year }: ChapterTrafficLightsParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterChapterTrafficLights', {
      IdRegion: regionId, IdOrg: chapterId, Month: month, Year: year,
    });
  }

  /** @wire LIVE */
  getChapterVisitorReport({
    chapterId, startDate, endDate, category, firstName, lastName,
  }: ChapterVisitorReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterChapterVisitor', {
      IdOrg: chapterId, startDate, endDate, Category: category,
      firstName: firstName?.trim() ? firstName : '%', lastName: lastName?.trim() ? lastName : '%', __exports_details: 1,
    });
  }

  /** @wire LIVE */
  getVisitorRegistrationReport({ chapterId, startDate, endDate }: DatedChapterReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterProspectiveVisitorRegistration', {
      IdOrg: chapterId, startDate, endDate, __exports_details: 1,
    });
  }

  /** @wire LIVE */
  getVisitorNotAttendedReport({ chapterId, startDate, endDate }: DatedChapterReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterProspectiveVisitorAbsence', {
      IdOrg: chapterId, startDate, endDate, __exports_details: 1,
    });
  }

  /** @wire LIVE */
  getMembershipDuesReport({ chapterId, endDate }: MembershipDuesReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterMembershipDues', { IdOrg: chapterId, endDate });
  }

  /** @wire LIVE */
  getMeetingNotesReport({ chapterId }: ChapterReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterMeetingNotesReport', { IdOrg: chapterId });
  }

  /** @wire STATIC */
  getMemberTrainingReport({
    eventTypeIds, chapterId, startDate, endDate, showNotAttendedOnly,
  }: MemberTrainingReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterMemberTraining', {
      MSIdEventType: typeof eventTypeIds === 'string' ? eventTypeIds : eventTypeIds.join(','),
      IdOrg: chapterId, startDate, endDate, ShowDetails: showNotAttendedOnly ? 'Yes' : 'No', __exports_details: 1,
    });
  }

  /** @wire STATIC */
  getLengthOfMembershipReport({
    chapterId, chapterName, regionName, countryName,
  }: LengthOfMembershipReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterLengthOfMembership', {
      IdOrg: chapterId, __heading_chapter: chapterName, __heading_region: regionName,
      __heading_country: countryName, __exports_details: 1,
    });
  }

  /** @wire LIVE */
  getSponsorReport({ chapterId, startDate, endDate }: DatedChapterReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterSponsorNewReport', { IdOrg: chapterId, startDate, endDate });
  }

  /** @wire LIVE */
  getRegionalLeadershipReport({ regionId, chapterId }: ChapterRegionReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterRegionalLeadershipReport', { IdRegion: regionId, IdOrg: chapterId });
  }

  /** @wire LIVE */
  getSpeakerReport({ regionId, startDate, endDate, chapterId, chapterIds }: SpeakerReportParams): Promise<RawReport> {
    const all = String(chapterId) === '-1';
    const path = secure + 'reportsChapterCustomSpeakerReport' + (all ? 'All' : '');
    return this.runRawReport(path, {
      IdRegion: regionId, startDate, endDate, IdOrg: chapterId,
      MSIdChapters: all ? (chapterIds ?? []).join(',') : undefined,
    });
  }

  /** @wire LIVE Member Details is a list of links to the four member subreports. */
  getMemberDetailsReport({ countryId, regionId, chapterId }: ActionMenuParams): Promise<RawReport> {
    return this.runRawReport(memberDetailsPath, { countryId, regionId, chapterId });
  }

  /** @wire LIVE */
  getMemberBioReport({ membershipId, regionName }: MemberSubReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterCustomViewMemberBio', { IdMembership: membershipId, IdOrg: regionName });
  }

  /** @wire LIVE */
  getMemberCommercialReport({ membershipId, regionName }: MemberSubReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterCustomViewMemberCommercial', { IdMembership: membershipId, IdOrg: regionName });
  }

  /** @wire LIVE */
  getMemberGainsReport({ membershipId, regionName }: MemberSubReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterCustomViewMemberGains', { IdMembership: membershipId, IdOrg: regionName });
  }

  /** @wire LIVE */
  getMemberTopsReport({ membershipId, regionName }: MemberSubReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterCustomViewMemberTops', { IdMembership: membershipId, IdOrg: regionName });
  }

  /** @wire LIVE */
  getReferralsGivenReport({
    membershipId, startDate, endDate, chapterId, ignoreReportHeadingLocation,
  }: PersonalReferralsGivenReportParams): Promise<PersonalReferralsGivenReport> {
    return this.runPersonalModuleReport(
      secure + 'reportsChapterMemberModuleReferralsGiven',
      {
        IdMembership: membershipId,
        startDate,
        endDate,
        __heading_chapter: chapterId ?? '-1',
        ...(ignoreReportHeadingLocation ? { ignoreReportHeadingLocation: 'true' } : {}),
      },
      personalReferralsGivenHeaders,
      PersonalReferralGivenRowSchema,
    );
  }

  /** @wire LIVE */
  getTyfcbGivenReport({
    membershipId, startDate, endDate, chapterId,
  }: PersonalMemberReportParams): Promise<PersonalTyfcbGivenReport> {
    return this.runPersonalModuleReport(
      secure + 'reportsChapterMemberModuleTyfcbGiven',
      {
        IdMembership: membershipId,
        startDate,
        endDate,
        __heading_country: '-1',
        __heading_region: '-1',
        __heading_chapter: chapterId ?? '-1',
      },
      personalTyfcbGivenHeaders,
      PersonalTyfcbGivenRowSchema,
    );
  }

  /** @wire LIVE */
  getOneToOneReport({
    membershipId, startDate, endDate, chapterId,
  }: PersonalMemberReportParams): Promise<PersonalOneToOneReport> {
    return this.runPersonalModuleReport(
      secure + 'reportsChapterMemberModuleOneToOne',
      {
        IdMembership: membershipId,
        startDate,
        endDate,
        __heading_country: '-1',
        __heading_region: '-1',
        __heading_chapter: chapterId ?? '-1',
      },
      personalOneToOneHeaders,
      PersonalOneToOneRowSchema,
    );
  }

  /** @wire LIVE */
  getCeuReport({
    membershipId, startDate, endDate, chapterId,
  }: PersonalMemberReportParams): Promise<PersonalCeuReport> {
    return this.runPersonalModuleReport(
      secure + 'reportsChapterMemberModuleCeu',
      {
        IdMembership: membershipId,
        startDate,
        endDate,
        __heading_country: '-1',
        __heading_region: '-1',
        __heading_chapter: chapterId ?? '-1',
      },
      personalCeuHeaders,
      PersonalCeuRowSchema,
    );
  }

  /** @wire LIVE */
  getReferralTrackingSheetReport({
    membershipId, startDate, endDate, countryId, regionId, chapterId,
  }: PersonalReferralTrackingSheetReportParams): Promise<PersonalReferralTrackingSheetReport> {
    return this.runPersonalModuleReport(
      secure + 'reportsChapterMemberModuleReferralTrackingSheet',
      {
        IdMembership: membershipId,
        startDate,
        endDate,
        __heading_country: countryId ?? '-1',
        __heading_region: regionId ?? '-1',
        __heading_chapter: chapterId ?? '-1',
      },
      personalReferralTrackingSheetHeaders,
      PersonalReferralTrackingSheetRowSchema,
    );
  }

  /** @wire LIVE */
  getPersonalMeetingActivitySheetReport({
    membershipId, startDate, endDate, layoutType = 'table', showExport = 'Y',
  }: PersonalMeetingActivitySheetReportParams): Promise<RawReport> {
    return this.runRawReport(secure + 'reportsChapterMemberModulePersonalMeetingActivitySheet', {
      IdMembership: membershipId,
      startDate,
      endDate,
      layoutType,
      __show_export: showExport,
    });
  }

  private async runPersonalModuleReport<T>(
    reportPath: string,
    query: RequestParams,
    mapping: Record<string, string>,
    schema: z.ZodType<T>,
  ): Promise<PersonalTypedReport<T>> {
    const { $, exports, sort } = await this.loadReport(reportPath, query);
    const rows = readPersonalModuleRows($, mapping, schema, reportPath, this.strict);
    return { rows, ...exports, ...sort };
  }

  private readRosterLeadership(
    $: CheerioAPI, table: AnyNode, endpoint: string,
  ): Pick<ChapterRosterReport, keyof RosterLeadershipRow> {
    const label = 'roster leadership';
    const headers = readHeaders($, table);
    requireHeaders(headers, Object.values(leadershipHeaders), endpoint, label, this.strict);
    const flat = projectRows(dataRows($, table), headers, leadershipHeaders, RosterLeadershipRowSchema, endpoint, label);
    const roles: Pick<ChapterRosterReport, keyof RosterLeadershipRow> = { officers: [], regionalLeadership: [] };
    const fields = ['officers', 'regionalLeadership'] as const;

    for (const row of tableRows($, table)) {
      const cells = $(row).children('td').toArray();
      const nested = cells.map(cell => $(cell).find('table').toArray());
      if (!nested.length || !nested.every(tables => tables.length)) continue;
      if (cells.length !== headers.length || nested.some(tables => tables.length !== 1) ||
          $(cells).is('[colspan]:not([colspan="1"]), [rowspan]:not([rowspan="1"])')) {
        tableError(endpoint, label, 'table.rows', 'Expected one table in each leadership column');
      }
      for (const field of fields) {
        const column = nested[headers.indexOf(leadershipHeaders[field])]?.[0];
        if (!column) continue;
        const entries = dataRows($, column);
        for (const [index, entry] of entries.entries()) {
          if (entry.spansColumns || entry.cells.length !== 3) {
            tableError(endpoint, label, `table.${field}.rows.${index}`, 'Expected three unspanned cells');
          }
          const text = entry.cells.filter(Boolean).join(' ');
          if (text) roles[field].push(text);
        }
      }
    }

    for (const field of fields) {
      roles[field].push(...flat.map(row => row[field]).filter(Boolean));
    }
    return roles;
  }

  private async loadReport(reportPath: string, query: RequestParams) {
    const wrapper = await this.legacy.getHtml(reportPath, { query });
    const base = resolveEndpoint(this.legacy['config'].webBaseUrl, reportPath);
    if (base.pathname === memberDetailsPath) {
      return {
        $: load(wrapper),
        html: wrapper,
        sortLinks: [],
        exports: this.reportExports({}, base.pathname),
        sort: this.reportSortControls([], base.pathname),
      };
    }
    const $wrapper = load(wrapper);
    const viewer = $wrapper('iframe[src]').toArray().map(node => parseLink($wrapper(node).attr('src'), base.href))
      .find(url => url?.origin === base.origin && url.pathname === viewerPath && Boolean(url.searchParams.get('crypt')));
    if (!viewer) {
      throw new BniSchemaValidationError(base.pathname, [
        { path: 'iframe.src', code: 'custom', message: 'Expected a secureWebReport iframe with a crypt parameter' },
      ], 'html');
    }

    const html = await this.legacy.getHtml(viewer.href);
    const $ = load(html);
    const exportLinks: ReportExportLinks = {};
    const sortLinks: ReportSortLink[] = [];
    const seenSortLinks = new Set<string>();
    $('a[href]').each((_, anchor) => {
      const link = $(anchor);
      const url = parseLink(link.attr('href'), viewer.href);
      if (!url || url.origin !== viewer.origin || url.pathname !== webReportPath) return;
      const params = url.searchParams;
      if (params.get('ReportType') === 'XLS') {
        const key = params.has('__hide_headers') || params.get('__export_details') === 'true'
          ? 'exportWithoutHeaders' : 'export';
        if (!params.get('reportId')) params.set('reportId', base.pathname.slice(secure.length));
        exportLinks[key] ??= url.href;
      } else if ((params.has('orderby') || params.has('direction')) && !seenSortLinks.has(url.href)) {
        seenSortLinks.add(url.href);
        sortLinks.push({
          url: url.href, label: normalizeText(link.text()),
          orderby: params.get('orderby'), direction: params.get('direction'),
        });
      }
    });
    return {
      $,
      html,
      sortLinks,
      exports: this.reportExports(exportLinks, base.pathname),
      sort: this.reportSortControls(sortLinks, base.pathname),
    };
  }

  private reportSortControls(sortLinks: ReportSortLink[], endpoint: string): ReportSortControls {
    return {
      sortLinks,
      sortBy: async target => {
        let url: string | undefined;
        if (typeof target === 'string') {
          const direct = sortLinks.find(link => link.url === target);
          if (direct) {
            url = direct.url;
          } else {
            const lower = target.toLowerCase();
            url = sortLinks.find(link =>
              link.orderby === target ||
              link.orderby?.toLowerCase() === lower ||
              link.label.toLowerCase() === lower,
            )?.url;
          }
        } else if (target.url) {
          url = sortLinks.find(link => link.url === target.url)?.url;
        } else {
          url = sortLinks.find(link => {
            if (target.orderby !== undefined && link.orderby?.toLowerCase() !== target.orderby.toLowerCase()) return false;
            if (target.direction !== undefined && link.direction?.toLowerCase() !== target.direction.toLowerCase()) return false;
            if (target.label !== undefined && link.label.toLowerCase() !== target.label.toLowerCase()) return false;
            return target.orderby !== undefined || target.direction !== undefined || target.label !== undefined;
          })?.url;
        }
        if (!url) {
          throw new BniSchemaValidationError(endpoint, [
            { path: 'sortLinks', code: 'custom', message: 'Expected requested report sort link' },
          ], 'html');
        }
        return this.sortReport(url);
      },
    };
  }

  private reportExports(exportLinks: ReportExportLinks, endpoint: string): ReportExports {
    return {
      exportLinks,
      exportXls: async ({ withoutHeaders = false } = {}) => {
        const url = withoutHeaders ? exportLinks.exportWithoutHeaders : exportLinks.export;
        if (!url) {
          throw new BniSchemaValidationError(endpoint, [
            { path: 'exportLinks', code: 'custom', message: 'Expected requested XLS export link' },
          ], 'html');
        }
        return this.exportReportXls(url);
      },
    };
  }
}
