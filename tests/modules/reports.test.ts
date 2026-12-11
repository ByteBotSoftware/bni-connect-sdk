import { describe, expect, it, vi } from 'vitest';
import { ApiTransport } from '../../src/core/api-transport.js';
import { BniSchemaValidationError, BniWriteNotAllowedError } from '../../src/core/errors.js';
import { LegacyTransport } from '../../src/core/legacy-transport.js';
import { ReportsModule } from '../../src/modules/reports.js';
import type { RawReport } from '../../src/modules/reports.js';
import { SlipsModule } from '../../src/modules/slips.js';
import type { ReferralTrackingLineEditPayload } from '../../src/modules/slips.js';

const base = 'https://bni.example.test';
const secure = '/web/secure/';
const viewer = secure + 'secureWebReport?crypt=example-report';
const wrapper = `<iframe id="reportsIFrame" src="${viewer}"></iframe>`;
const chapter = { chapterId: 'example-chapter' };
const region = { ...chapter, regionId: 'example-region' };
const org = { ...region, countryId: 'example-country' };
const dated = { ...chapter, startDate: '01/01/2026', endDate: '01/31/2026' };
const datedQuery = { IdOrg: chapter.chapterId, startDate: dated.startDate, endDate: dated.endDate };

function setup(options: { allowWrites?: boolean; strictValidation?: boolean } = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>();
  const config = { ...options, fetch, webBaseUrl: base };
  const legacy = new LegacyTransport(config);
  const request = (index: number) => {
    const [url, init] = fetch.mock.calls[index]!;
    return { url: new URL(String(url)), init };
  };
  const reportHtml = (html: string) =>
    fetch.mockResolvedValueOnce(new Response(wrapper)).mockResolvedValueOnce(new Response(html));
  return { fetch, reports: new ReportsModule(legacy), slips: new SlipsModule(new ApiTransport(config), legacy), request, reportHtml };
}

function tr(tag: 'th' | 'td', cells: string[]) {
  return `<tr>${cells.map(cell => `<${tag}>${cell}</${tag}>`).join('')}</tr>`;
}

function table(id: string, headers: string[], ...rows: string[][]) {
  return `<table id="${id}">${tr('th', headers)}${rows.map(row => tr('td', row)).join('')}</table>`;
}

function groupedMemberTable(id: string, primaryHeaders: string, cells: string[], metricHeaders: string[] = []) {
  return `<table id="${id}">
    <tr><th colspan="2">Member Name</th>${primaryHeaders}</tr>
    ${tr('th', ['Sort First', 'Sort Last', ...metricHeaders])}
    <tr><td colspan="2">Fixture Member</td>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>
  </table>`;
}

const summaryHeaders = [
  'Member Name', 'P', 'A', 'L', 'M', 'S', 'RGI', 'RGO', 'RRI', 'RRO', 'V', '1-2-1', 'TYFCB', 'CEU',
  'Sort First', 'Sort Last',
];
const summaryRow = ['Jane Example', '4', '2', '0', '0', '0', '2', '1,000', '3', '0', '0', '5', '$1,234.50', '2.5', 'Jane', 'Example'];
const absenceHeaders = ['Member Name', 'A', 'M', 'L', 'S', 'Sort First', 'Sort Last'];

describe('report action menus', () => {
  it('posts read-only forms, cascades zero IDs, and validates recursive nodes', async () => {
    const { reports, fetch, request } = setup();
    const leaf = {
      text: 'Chapter Roster Report', name: 'reports.roster', link: secure + 'reportsChapterRosterForm',
      altLink: 'reportsChapterRoster', helpLink: 'https://help.example.test/reports', cssClass: '',
      tab: true, hide: false, displayOrder: 2, sub: [],
    };
    const node = { ...leaf, text: 'Chapter', name: null, link: '#chapter', altLink: null, helpLink: null,
      tab: false, displayOrder: null, sub: [leaf] };
    const menu = { menuJsonVO: [node] };
    fetch.mockResolvedValueOnce(Response.json(menu))
      .mockResolvedValueOnce(Response.json({ menuJsonVO: [] }))
      .mockResolvedValueOnce(Response.json({ menuJsonVO: [{ ...node, sub: [{ ...leaf, hide: 'example-private-text' }] }] }));

    await expect(reports.getReportsActionMenu(org)).resolves.toEqual(menu);
    await expect(reports.getOperationsActionMenu({ ...org, countryId: 0 })).resolves.toEqual({ menuJsonVO: [] });
    await expect(reports.getReportsActionMenu(org)).rejects.toMatchObject({
      endpoint: secure + 'reportsActionMenuJson',
      issues: [expect.objectContaining({ path: 'menuJsonVO.0.sub.0.hide' })],
    });
    expect(request(0).url.pathname).toBe(secure + 'reportsActionMenuJson');
    expect(request(0).init?.method).toBe('POST');
    expect(Object.fromEntries(request(0).init?.body as URLSearchParams)).toEqual(org);
    expect(request(1).url.pathname).toBe(secure + 'operationsActionMenuJson');
    expect(Object.fromEntries(request(1).init?.body as URLSearchParams)).toEqual({
      countryId: '', regionId: '', chapterId: '',
    });
  });
});

describe('BIRT viewer', () => {
  it('resolves the iframe, extracts XLS and sort links, and downloads content and headers together', async () => {
    const { reports, fetch, request, reportHtml } = setup();
    const webReport = 'WebReport?__params_key=example-run';
    const xls = webReport + '&amp;ReportType=XLS&amp;encryptString=example%2Bexport&amp;firstTime=0&amp;reportId=';
    const sort = webReport + '&amp;orderby=&amp;direction=ASC';
    const html = `
      <a href="${xls}">Export</a>
      <a href="${xls}&amp;__export_details=true&amp;__hide_headers=1">Export without Headers</a>
      <a href="${sort}">Sort First</a><a href="${sort}">Sort First</a>
      <a href="https://other.example.test/web/secure/${xls}">External</a>
      ${table('report_main', ['Synthetic Column'], ['value'])}`;
    reportHtml(html);
    const bytes = Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0]);
    fetch.mockResolvedValueOnce(new Response(bytes, {
      headers: { 'Content-Type': 'application/vnd.ms-excel', 'Content-Disposition': 'attachment; filename=example.xls' },
    })).mockResolvedValueOnce(new Response('<p>Sorted</p>'));

    const result = await reports.getMeetingNotesReport(chapter);
    expect(result.html).toBe(html);
    expect(result.tables).toEqual([{ id: 'report_main', headers: ['Synthetic Column'], rows: [['value']] }]);
    expect(request(0).url.pathname).toBe(secure + 'reportsChapterMeetingNotesReport');
    expect(request(1).url.href).toBe(base + viewer);
    expect(result.sortLinks).toEqual([{
      url: base + secure + webReport + '&orderby=&direction=ASC',
      label: 'Sort First', orderby: '', direction: 'ASC',
    }]);
    expect(new URL(result.exportLinks.export!).searchParams.get('reportId')).toBe('reportsChapterMeetingNotesReport');
    await expect(result.exportXls({ withoutHeaders: true })).resolves.toEqual({
      bytes, contentType: 'application/vnd.ms-excel', contentDisposition: 'attachment; filename=example.xls',
    });
    expect(request(2).url.searchParams.get('encryptString')).toBe('example+export');
    expect(request(2).url.searchParams.get('__hide_headers')).toBe('1');
    await expect(reports.sortReport(result.sortLinks[0]!.url)).resolves.toBe('<p>Sorted</p>');
    expect(request(3).url.searchParams.get('direction')).toBe('ASC');
  });

  it('rejects a missing or off-origin iframe without fetching a second URL', async () => {
    const { reports, fetch } = setup();
    fetch.mockResolvedValueOnce(new Response('<iframe src="https://other.example.test/web/secure/secureWebReport?crypt=example"></iframe>'));
    await expect(reports.getChapterRoster(chapter)).rejects.toMatchObject({
      name: 'BniSchemaValidationError',
      endpoint: secure + 'reportsChapterRoster',
      issues: [expect.objectContaining({ path: 'iframe.src' })],
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('returns the Member Details list directly and rejects exports when the toolbar has no XLS link', async () => {
    const { reports, fetch, request } = setup();
    const html = '<a class="reportslistlinks" href="/web/secure/reportsChapterCustomViewMemberBioForm">Bio</a>';
    fetch.mockResolvedValueOnce(new Response(html));
    const result = await reports.getMemberDetailsReport(org);
    expect(result.html).toBe(html);
    expect(request(0).url.pathname).toBe(secure + 'reportsChapterMemberDetailsForm');
    expect(Object.fromEntries(request(0).url.searchParams)).toEqual(org);
    expect(result.exportLinks).toEqual({});
    await expect(result.exportXls()).rejects.toBeInstanceOf(BniSchemaValidationError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('live report tables', () => {
  it('parses a roster with sort controls under the member name and a separate metrics group', async () => {
    const { reports, reportHtml } = setup();
    reportHtml(groupedMemberTable('__bookmark_1',
      '<th rowspan="2">Classification</th><th rowspan="2">Company Name</th><th rowspan="2">Phone</th>' +
        '<th colspan="6">Data shows last 90 days</th>',
      ['Fixture Classification', 'Fixture Company', '', '1', '2', '3', '4', '5', '6'],
      ['G', 'R', 'V', '121', 'L', 'Abs']));
    await expect(reports.getChapterRoster(chapter)).resolves.toMatchObject({
      members: [{
        memberName: 'Fixture Member', classification: 'Fixture Classification', companyName: 'Fixture Company', phone: '',
        dataLast90Days: '', sortFirst: '', sortLast: '', g: 1, r: 2, v: 3, col121: 4, l: 5, abs: 6,
      }],
    });
  });

  it('keeps entries from both nested roster leadership lists and validates their row widths', async () => {
    const { reports, reportHtml } = setup();
    const roster = groupedMemberTable('__bookmark_1',
      '<th rowspan="2">Classification</th><th rowspan="2">Company Name</th><th rowspan="2">Phone</th>' +
        '<th colspan="6">Data shows last 90 days</th>',
      ['Fixture Classification', 'Fixture Company', '', '1', '2', '3', '4', '5', '6'],
      ['G', 'R', 'V', '121', 'L', 'Abs']);
    const roles = `<table>
      ${tr('th', ['Officers', 'Regional Leadership'])}
      <tr><td><table>${tr('td', ['Officer Role', 'Fixture Officer', 'Extension 1'])}
        ${tr('td', ['Second Role', '', ''])}</table></td>
        <td><table>${tr('td', ['Regional Role', 'Fixture Leader', ''])}</table></td></tr>
      ${tr('td', ['Fixture Officer Note', ''])}
    </table>`;
    reportHtml(roles + roster);
    await expect(reports.getChapterRoster(chapter)).resolves.toMatchObject({
      officers: ['Officer Role Fixture Officer Extension 1', 'Second Role', 'Fixture Officer Note'],
      regionalLeadership: ['Regional Role Fixture Leader'],
    });
    reportHtml(roles.replace('<td>Extension 1</td>', '') + roster);
    await expect(reports.getChapterRoster(chapter)).rejects.toMatchObject({
      issues: [expect.objectContaining({ path: 'table.officers.rows.0' }), expect.anything()],
    });
  });

  it('maps the Summary PALMS metrics when a spanning name cell replaces the sort cells', async () => {
    const { reports, reportHtml } = setup();
    reportHtml(groupedMemberTable('report_main1',
      summaryHeaders.slice(1, -2).map(header => `<th rowspan="2">${header}</th>`).join(''), summaryRow.slice(1, -2)));
    await expect(reports.getSummaryPalms(dated)).resolves.toMatchObject({
      rows: [{
        memberName: 'Fixture Member', p: 4, a: 2, l: 0, m: 0, s: 0, rgi: 2, rgo: 1000, rri: 3, rro: 0, v: 0,
        oneToOne: 5, tyfcb: 1234.5, ceu: 2.5, sortFirst: '', sortLast: '',
      }],
    });
  });

  it('parses grouped absence rows and rejects missing or misplaced name spans', async () => {
    const { reports, reportHtml } = setup();
    const html = groupedMemberTable('report_main',
      absenceHeaders.slice(1, -2).map(header => `<th rowspan="2">${header}</th>`).join(''), ['2', '1', '3', '4']);
    reportHtml(html);
    await expect(reports.getAbsenceReport(dated)).resolves.toMatchObject({
      rows: [{ memberName: 'Fixture Member', a: 2, m: 1, l: 3, s: 4, sortFirst: '', sortLast: '' }],
    });
    const invalid = [
      html.replace('<td colspan="2">', '<td>'),
      html.replace('<td colspan="2">Fixture Member</td><td>2</td>',
        '<td>Fixture Member</td><td colspan="2">2</td>'),
    ];
    for (const markup of invalid) {
      reportHtml(markup);
      await expect(reports.getAbsenceReport(dated)).rejects.toMatchObject({
        issues: [expect.objectContaining({ path: 'table.rows.0' }), expect.anything()],
      });
    }
  });

  it('parses the roster and its separate leadership table with a grouped metric heading', async () => {
    const { reports, reportHtml, request } = setup();
    const roles = table('leadership', ['Officers', 'Regional Leadership'], ['Jane Example', 'Pat Example']);
    const firstHeaders = ['Member Name', 'Classification', 'Company Name', 'Phone'];
    const metricHeaders = ['Sort First', 'Sort Last', 'G', 'R', 'V', '121', 'L', 'Abs'];
    const rows = [
      `<tr>${firstHeaders.map(header => `<th rowspan="2">${header}</th>`).join('')}<th colspan="8">Data shows last 90 days</th></tr>`,
      tr('th', metricHeaders),
      tr('td', ['Jane Example', 'Accounting', 'Example Co', '555-0100', 'Jane', 'Example', '1', '2', '3', '4', '5', '6']),
    ];
    reportHtml(`<table><tr><td>${roles}<table id="__bookmark_1">${rows.join('')}</table></td></tr></table>`);
    const result = await reports.getChapterRoster(chapter);
    expect(request(0).url.search).toBe('?IdOrg=example-chapter');
    expect(result.officers).toEqual(['Jane Example']);
    expect(result.regionalLeadership).toEqual(['Pat Example']);
    expect(result.members).toEqual([{
      memberName: 'Jane Example', classification: 'Accounting', companyName: 'Example Co', phone: '555-0100',
      dataLast90Days: '', sortFirst: 'Jane', sortLast: 'Example', g: 1, r: 2, v: 3, col121: 4, l: 5, abs: 6,
    }]);
  });

  it('parses summary counts, currency, and CEUs in the documented header order', async () => {
    const { reports, reportHtml, request } = setup();
    reportHtml(table('report_main1', ['<span> Member&nbsp; Name </span>', ...summaryHeaders.slice(1)], summaryRow));
    const result = await reports.getSummaryPalms({ ...dated, showDroppedMembers: true });
    expect(Object.fromEntries(request(0).url.searchParams)).toEqual({
      ...datedQuery, ShowDetails: 'true', __exports_details: '1',
    });
    expect(result.rows).toEqual([{
      memberName: 'Jane Example', p: 4, a: 2, l: 0, m: 0, s: 0, rgi: 2, rgo: 1000, rri: 3, rro: 0, v: 0,
      oneToOne: 5, tyfcb: 1234.5, ceu: 2.5, sortFirst: 'Jane', sortLast: 'Example',
    }]);
  });

  it('validates meetings and both Personal PALMS sections', async () => {
    const { reports, reportHtml, request } = setup();
    const meetings = table('report_main1', ['Meeting Date', 'A', 'RGI', 'RGO', 'RRI', 'RRO', 'V', '1-2-1', 'TYFCB', 'CEU'],
      ['01/04/2026', 'A', '0', '1', '2', '0', '1', '1', '$0.00', '0']);
    const sponsored = `<table id="avoid-print-page-break_1">
      <tr><th colspan="4">Number of Members Sponsored: 1</th></tr>
      ${tr('th', ['Name of Sponsored Member', 'Region of Sponsored Member', 'Chapter of Sponsored Member', 'Application Date of Sponsored Member'])}
      ${tr('td', ['Pat Example', 'Example Region', 'Example Chapter', '01/18/2026'])}</table>`;
    const training = `<table id="avoid-print-page-break_2">
      <tr><th colspan="3">Training Information</th></tr>${tr('th', ['Date of Event Attended', 'Event Name', 'Event Type'])}
      ${tr('td', ['01/06/2026', 'Example Event', 'Example Training'])}</table>`;
    reportHtml(meetings + sponsored + training);
    const result = await reports.getPersonalPalms({ ...dated, chapterId: 'encrypted-example', membershipId: 'example-membership' });
    expect(Object.fromEntries(request(0).url.searchParams)).toEqual({
      ...datedQuery, IdOrg: 'encrypted-example', IdMembership: 'example-membership',
    });
    expect(result.rows[0]).toMatchObject({ meetingDate: '01/04/2026', a: 'A', rro: 0, rri: 2, tyfcb: 0 });
    expect(result.sponsoredMembers[0]).toMatchObject({ sponsoredName: 'Pat Example', sponsoredApplicationDate: '01/18/2026' });
    expect(result.trainings[0]).toMatchObject({ trainingEventName: 'Example Event' });
  });

  it('aligns attendance months and validates each member’s meeting cells', async () => {
    const { reports, reportHtml } = setup();
    const members = table('report_main1', ['Member Name', 'Sort First', 'Sort Last'],
      ['Jane Example', 'Jane', 'Example'], ['Pat Example', 'Pat', 'Example']);
    const june = table('report_main2', ['Jun', '12', '19'], ['P', 'A'], ['S', 'P']);
    const july = table('report_main3', ['Jul', '03'], ['L'], ['M']);
    reportHtml(`<table id="grid_1"><tr><td>${members}</td><td>${june}</td><td>${july}</td></tr></table>`);

    const { months, members: rows } = await reports.getPalmsAttendance(dated);
    expect(months).toEqual([{ month: 'Jun', days: ['12', '19'] }, { month: 'Jul', days: ['03'] }]);
    expect(rows).toEqual([
      { memberName: 'Jane Example', sortFirst: 'Jane', sortLast: 'Example', attendance: [['P', 'A'], ['L']] },
      { memberName: 'Pat Example', sortFirst: 'Pat', sortLast: 'Example', attendance: [['S', 'P'], ['M']] },
    ]);
  });

  it('parses absence counts and classification coverage', async () => {
    const { reports, reportHtml, request } = setup();
    reportHtml(table('report_main', absenceHeaders, ['Jane Example', '2', '1', '3', '4', 'Jane', 'Example']));
    reportHtml(table('__bookmark_1', [
      'Classifications your chapter doesn&#39;t have', 'Number of chapters that have this classification',
    ], ['Example Classification', '22']));
    await expect(reports.getAbsenceReport(dated)).resolves.toMatchObject({
      rows: [{ memberName: 'Jane Example', a: 2, m: 1, l: 3, s: 4, sortFirst: 'Jane', sortLast: 'Example' }],
    });
    await expect(reports.getClassificationsNotInChapter(region)).resolves.toMatchObject({
      rows: [{ classification: 'Example Classification', chapterCount: 22 }],
    });
    expect(Object.fromEntries(request(2).url.searchParams)).toEqual({ IdOrg: chapter.chapterId, IdRegion: region.regionId });
  });

  it.each([
    ['missing table', table('wrong_id', absenceHeaders)],
    ['missing header', table('report_main', absenceHeaders.slice(0, -1))],
    ['renamed header', table('report_main', ['Jane Private Example', ...absenceHeaders.slice(1)])],
    ['reordered headers', table('report_main', ['Member Name', 'M', 'A', 'L', 'S', 'Sort First', 'Sort Last'])],
  ])('rejects %s since strict header order is the default', async (_, html) => {
    const { reports, reportHtml } = setup();
    reportHtml(html);
    const response = reports.getAbsenceReport(dated);
    await expect(response).rejects.toMatchObject({
      endpoint: secure + 'reportsChapterCustomAbsenceReport',
      issues: [
        { path: 'table.headers', code: 'custom', message: expect.stringMatching(/^Expected headers .* but got /u) },
        expect.objectContaining({ message: '#report_main' }),
      ],
    });
    await expect(response).rejects.not.toThrow('Jane Private Example');
  });

  it('maps lenient headers by name and still rejects malformed row values', async () => {
    const { reports, reportHtml } = setup({ strictValidation: false });
    const reordered = ['Member Name', 'M', 'A', 'L', 'S', 'Sort First', 'Sort Last'];
    reportHtml(table('report_main', reordered, ['Jane Example', '3', '2', '0', '0', 'Jane', 'Example']));
    reportHtml(table('report_main', reordered, ['Jane Private Example', '4broken', '2', '0', '0', 'Jane', 'Example']));
    await expect(reports.getAbsenceReport(dated)).resolves.toMatchObject({ rows: [{ a: 2, m: 3 }] });
    const response = reports.getAbsenceReport(dated);
    await expect(response).rejects.toMatchObject({ issues: [expect.objectContaining({ path: 'table.rows.0.m' }), expect.anything()] });
    await expect(response).rejects.not.toThrow(/Jane Private Example|4broken/u);
  });

  it('rejects shifted cells and garbage in a later row', async () => {
    const { reports, reportHtml } = setup();
    reportHtml(table('report_main1', summaryHeaders, summaryRow, summaryRow.slice(0, -1)));
    const invalid = [...summaryRow];
    invalid[12] = 'Jane Private Example, 555-0100';
    reportHtml(table('report_main1', summaryHeaders, summaryRow, invalid));
    await expect(reports.getSummaryPalms(dated)).rejects.toMatchObject({
      issues: [expect.objectContaining({ path: 'table.rows.1' }), expect.anything()],
    });
    const response = reports.getSummaryPalms(dated);
    await expect(response).rejects.toMatchObject({
      issues: [expect.objectContaining({ path: 'table.rows.1.tyfcb' }), expect.anything()],
    });
    await expect(response).rejects.not.toThrow(/Jane Private Example|555-0100/u);
  });
});

describe('static report requests', () => {
  const month = { month: '01', year: '2026' };
  const wireMonth = { Month: '01', Year: '2026' };
  const subReport = { membershipId: 'example-member', regionName: 'Example Region' };
  const subQuery = { IdMembership: subReport.membershipId, IdOrg: subReport.regionName };
  const cases: [string, (reports: ReportsModule) => Promise<RawReport>, Record<string, string>][] = [
    ['reportsChapterVP', reports => reports.getVpReport({ ...chapter, ...month }),
      { IdOrg: chapter.chapterId, ...wireMonth }],
    ['reportsChapterCumulativeVP', reports => reports.getCumulativeVpReport({
      ...chapter, fromMonth: '01', fromYear: '2026', toMonth: '03', toYear: '2026',
    }), { IdOrg: chapter.chapterId, FromMonth: '01', FromYear: '2026', ToMonth: '03', ToYear: '2026' }],
    ['reportsChapterChapterTrafficLights', reports => reports.getChapterTrafficLights({ ...region, ...month }),
      { IdRegion: region.regionId, IdOrg: chapter.chapterId, ...wireMonth }],
    ['reportsChapterChapterVisitor', reports => reports.getChapterVisitorReport({
      ...dated, category: 'example-category', firstName: '  ', lastName: 'Example & Co',
    }), { ...datedQuery, Category: 'example-category', firstName: '%', lastName: 'Example & Co', __exports_details: '1' }],
    ['reportsChapterProspectiveVisitorRegistration', reports => reports.getVisitorRegistrationReport(dated),
      { ...datedQuery, __exports_details: '1' }],
    ['reportsChapterProspectiveVisitorAbsence', reports => reports.getVisitorNotAttendedReport(dated),
      { ...datedQuery, __exports_details: '1' }],
    ['reportsChapterMembershipDues', reports => reports.getMembershipDuesReport(dated),
      { IdOrg: chapter.chapterId, endDate: dated.endDate }],
    ['reportsChapterMeetingNotesReport', reports => reports.getMeetingNotesReport(chapter), { IdOrg: chapter.chapterId }],
    ['reportsChapterMemberTraining', reports => reports.getMemberTrainingReport({
      ...dated, eventTypeIds: ['example-a', 'example-b'], showNotAttendedOnly: true,
    }), { MSIdEventType: 'example-a,example-b', ...datedQuery, ShowDetails: 'Yes', __exports_details: '1' }],
    ['reportsChapterLengthOfMembership', reports => reports.getLengthOfMembershipReport({
      ...chapter, chapterName: 'Example Chapter', regionName: 'Example Region', countryName: 'Example Country',
    }), {
      IdOrg: chapter.chapterId, __heading_chapter: 'Example Chapter', __heading_region: 'Example Region',
      __heading_country: 'Example Country', __exports_details: '1',
    }],
    ['reportsChapterSponsorNewReport', reports => reports.getSponsorReport(dated), datedQuery],
    ['reportsChapterRegionalLeadershipReport', reports => reports.getRegionalLeadershipReport(region),
      { IdRegion: region.regionId, IdOrg: chapter.chapterId }],
    ['reportsChapterCustomSpeakerReport', reports => reports.getSpeakerReport({ ...dated, regionId: region.regionId }),
      { IdRegion: region.regionId, startDate: dated.startDate, endDate: dated.endDate, IdOrg: chapter.chapterId }],
    ['reportsChapterCustomSpeakerReportAll', reports => reports.getSpeakerReport({
      ...dated, regionId: region.regionId, chapterId: -1, chapterIds: ['example-a', 'example-b'],
    }), {
      IdRegion: region.regionId, startDate: dated.startDate, endDate: dated.endDate,
      IdOrg: '-1', MSIdChapters: 'example-a,example-b',
    }],
    ['reportsChapterCustomViewMemberBio', reports => reports.getMemberBioReport(subReport), subQuery],
    ['reportsChapterCustomViewMemberCommercial', reports => reports.getMemberCommercialReport(subReport), subQuery],
    ['reportsChapterCustomViewMemberGains', reports => reports.getMemberGainsReport(subReport), subQuery],
    ['reportsChapterCustomViewMemberTops', reports => reports.getMemberTopsReport(subReport), subQuery],
  ];
  it.each(cases)('GETs %s with wire query keys in order', async (path, execute, params) => {
    const { reports, reportHtml, request } = setup();
    reportHtml('<p>Example raw report</p>');
    await expect(execute(reports)).resolves.toMatchObject({ html: '<p>Example raw report</p>', tables: [], sortLinks: [] });
    expect(request(0).init?.method).toBe('GET');
    expect(request(0).url.pathname).toBe(secure + path);
    expect([...request(0).url.searchParams]).toEqual(Object.entries(params));
  });
});

describe('referral tracking validation', () => {
  const referral: ReferralTrackingLineEditPayload = {
    isFormSubmit: 'true',
    referralTrackingId: 'example-referral',
    editReferralTrackingTemperature: '3',
    TextDateFormat: 'mm/dd/yy',
    TextmaxLimitError: 'Example form error',
    orgId: 'example-org',
    regionId: 'example-region',
    orgChapterId: 'example-chapter',
    selectToMember: 'example-member',
    referralTrackingStatus: '3',
    referralTrackingComments: 'Example comment',
    referralTrackingDate: '01/04/2026',
    contactedOn: '01/05/2026',
  };

  it('posts the serialized edit form through the write gate and validates the response', async () => {
    const readOnly = setup();
    await expect(readOnly.slips.updateTrackedReferral(referral)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(readOnly.fetch).not.toHaveBeenCalled();

    const { slips, fetch, request } = setup({ allowWrites: true });
    fetch.mockResolvedValueOnce(Response.json({ message: 'success' }))
      .mockResolvedValueOnce(Response.json({ message: { detail: 'Example private text' } }));
    await expect(slips.updateTrackedReferral(referral)).resolves.toEqual({ message: 'success' });
    expect(request(0).init?.method).toBe('POST');
    expect(request(0).url.pathname).toBe(secure + 'referralTrackingLineEdit');
    expect(Object.fromEntries(request(0).init?.body as URLSearchParams)).toEqual(referral);
    const response = slips.updateTrackedReferral(referral);
    await expect(response).rejects.toMatchObject({ issues: [expect.objectContaining({ path: 'message' })] });
    await expect(response).rejects.not.toThrow('Example private text');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed date validation and tracked referral sheet responses', async () => {
    const { slips, fetch } = setup();
    fetch.mockResolvedValueOnce(Response.json({ message: true }))
      .mockResolvedValueOnce(Response.json({ trackedReferralDataList: [['Jane Private Example']] }));
    await expect(slips.isValidTrackingDateRange(dated)).rejects.toMatchObject({
      endpoint: secure + 'isValidMonthDiff',
      issues: [expect.objectContaining({ path: 'message' })],
    });
    const response = slips.listTrackedReferrals(dated);
    await expect(response).rejects.toMatchObject({
      endpoint: secure + 'referralTrackingSheetJson',
      issues: [expect.objectContaining({ path: 'trackedReferralDataList.0' })],
    });
    await expect(response).rejects.not.toThrow('Jane Private Example');
  });
});

describe('personal member-module reports', () => {
  const memberParams = { membershipId: 'fixture-member', startDate: '01/01/2026', endDate: '03/31/2026' };

  const referralsGivenHeaders = [
    'Date', 'To', 'Referral', 'Inside/Outside', 'Status', 'Phone Number',
    'Email', 'Comments', 'Referral Temp', 'Tracking Sheet Status', 'PALMS Status',
  ];
  const tyfcbGivenHeaders = [
    'Date', 'Thank you to', 'Amount', 'New/Repeat Business',
    'Tier 1 (inside) referral, Tier 2 (outside) referral, Tier 3+ referral', 'Comments', 'PALMS Status',
  ];
  const oneToOneHeaders = ['Date', 'Met with', 'Initiated by', 'Location', 'Topics', 'PALMS Status'];
  const ceuHeaders = ['Date', 'Course Title', 'Credits per Course', 'Qty Earned', 'Total Credits Earned', 'PALMS Status'];
  const trackingSheetHeaders = [
    'Date', 'Referral Name', 'Referral Phone', 'Referral Email', 'Referred By',
    'Referrer Notes', 'Last Updated', 'Status', 'TYFCB', 'Comments',
  ];

  it('parses Referrals Given with headers, export/sort helpers, and query parameters', async () => {
    const { reports, reportHtml, fetch, request } = setup();
    const sortHref = '/web/secure/WebReport?orderby=Date&direction=ASC';
    const exportHref = '/web/secure/WebReport?ReportType=XLS';
    reportHtml(
      `<a href="${exportHref}">Export</a><a href="${sortHref}">Date</a>` +
      table('__bookmark_1', referralsGivenHeaders, [
        '01/15/2026', 'Fixture Recipient', 'Fixture Lead', 'Inside', 'Given',
        '555-0100', 'lead@example.test', 'Warm intro', '5', 'Contacted', 'Approved',
      ]),
    );
    fetch.mockResolvedValueOnce(new Response('<p>Sorted Referrals</p>'));

    const result = await reports.getReferralsGivenReport({
      ...memberParams,
      chapterId: 'fixture-chapter',
      ignoreReportHeadingLocation: true,
    });
    expect(request(0).url.pathname).toBe(secure + 'reportsChapterMemberModuleReferralsGiven');
    expect(Object.fromEntries(request(0).url.searchParams)).toEqual({
      IdMembership: 'fixture-member',
      startDate: '01/01/2026',
      endDate: '03/31/2026',
      __heading_chapter: 'fixture-chapter',
      ignoreReportHeadingLocation: 'true',
    });
    expect(result.rows).toEqual([{
      date: '01/15/2026',
      to: 'Fixture Recipient',
      referral: 'Fixture Lead',
      insideOutside: 'Inside',
      status: 'Given',
      phoneNumber: '555-0100',
      email: 'lead@example.test',
      comments: 'Warm intro',
      referralTemp: '5',
      trackingSheetStatus: 'Contacted',
      palmsStatus: 'Approved',
    }]);
    expect(result.exportLinks.export).toContain('reportId=reportsChapterMemberModuleReferralsGiven');
    expect(result.sortLinks).toHaveLength(1);
    await expect(result.sortBy('Date')).resolves.toBe('<p>Sorted Referrals</p>');
    await expect(result.sortBy('MissingColumn')).rejects.toBeInstanceOf(BniSchemaValidationError);
  });

  it('parses TYFCB Given and skips BIRT spanned total footer rows', async () => {
    const { reports, reportHtml, request } = setup();
    const html = `<table id="report_main1">
      ${tr('th', tyfcbGivenHeaders)}
      ${tr('td', ['02/01/2026', 'Fixture Partner', '$1,250.00', 'New', 'Tier 1', 'Closed project', 'Approved'])}
      <tr><td colspan="2">Total</td><td>$1,250.00</td><td colspan="4"></td></tr>
    </table>`;
    reportHtml(html);

    const result = await reports.getTyfcbGivenReport(memberParams);
    expect(request(0).url.pathname).toBe(secure + 'reportsChapterMemberModuleTyfcbGiven');
    expect(Object.fromEntries(request(0).url.searchParams)).toEqual({
      IdMembership: 'fixture-member',
      startDate: '01/01/2026',
      endDate: '03/31/2026',
      __heading_country: '-1',
      __heading_region: '-1',
      __heading_chapter: '-1',
    });
    expect(result.rows).toEqual([{
      date: '02/01/2026',
      thankYouTo: 'Fixture Partner',
      amount: '$1,250.00',
      businessType: 'New',
      referralTier: 'Tier 1',
      comments: 'Closed project',
      palmsStatus: 'Approved',
    }]);
  });

  it('parses One-to-One, CEU, Referral Tracking Sheet, and Personal Meeting Activity Sheet reports', async () => {
    const { reports, reportHtml, request } = setup();
    reportHtml(table('one_to_one', oneToOneHeaders, [
      '02/10/2026', 'Fixture Peer', 'Fixture Member', 'Coffee Shop', 'GAINS review', 'Approved',
    ]));
    reportHtml(table('ceu_table', ceuHeaders, [
      '02/12/2026', 'Fixture Podcast', '1', '2', '2', 'Approved',
    ]));
    reportHtml(table('tracking_table', trackingSheetHeaders, [
      '02/14/2026', 'Fixture Prospect', '555-0199', 'prospect@example.test',
      'Fixture Referrer', 'Call Tuesday', '02/15/2026', 'Got the Business', '$500.00', 'Completed',
    ]));
    reportHtml(table('activity_sheet', ['With'], ['Fixture Peer']));

    const oneToOne = await reports.getOneToOneReport({ ...memberParams, chapterId: 'fixture-chapter' });
    expect(oneToOne.rows).toEqual([{
      date: '02/10/2026', metWith: 'Fixture Peer', initiatedBy: 'Fixture Member',
      location: 'Coffee Shop', topics: 'GAINS review', palmsStatus: 'Approved',
    }]);
    expect(request(0).url.pathname).toBe(secure + 'reportsChapterMemberModuleOneToOne');

    const ceu = await reports.getCeuReport(memberParams);
    expect(ceu.rows).toEqual([{
      date: '02/12/2026', courseTitle: 'Fixture Podcast', creditsPerCourse: '1',
      qtyEarned: '2', totalCreditsEarned: '2', palmsStatus: 'Approved',
    }]);
    expect(request(2).url.pathname).toBe(secure + 'reportsChapterMemberModuleCeu');

    const tracking = await reports.getReferralTrackingSheetReport({
      ...memberParams, countryId: 'fixture-country', regionId: 'fixture-region', chapterId: 'fixture-chapter',
    });
    expect(tracking.rows).toEqual([{
      date: '02/14/2026', referralName: 'Fixture Prospect', referralPhone: '555-0199',
      referralEmail: 'prospect@example.test', referredBy: 'Fixture Referrer',
      referrerNotes: 'Call Tuesday', lastUpdated: '02/15/2026',
      status: 'Got the Business', tyfcb: '$500.00', comments: 'Completed',
    }]);
    expect(Object.fromEntries(request(4).url.searchParams)).toEqual({
      IdMembership: 'fixture-member',
      startDate: '01/01/2026',
      endDate: '03/31/2026',
      __heading_country: 'fixture-country',
      __heading_region: 'fixture-region',
      __heading_chapter: 'fixture-chapter',
    });

    const activity = await reports.getPersonalMeetingActivitySheetReport(memberParams);
    expect(request(6).url.pathname).toBe(secure + 'reportsChapterMemberModulePersonalMeetingActivitySheet');
    expect(Object.fromEntries(request(6).url.searchParams)).toEqual({
      IdMembership: 'fixture-member',
      startDate: '01/01/2026',
      endDate: '03/31/2026',
      layoutType: 'table',
      __show_export: 'Y',
    });
    expect(activity.tables).toEqual([{ id: 'activity_sheet', headers: ['With'], rows: [['Fixture Peer']] }]);
    expect(activity.sortLinks).toEqual([]);
  });

  it('returns rows: [] cleanly for empty personal reports without failing', async () => {
    const { reports, reportHtml } = setup();
    reportHtml(table('empty_direct', oneToOneHeaders));
    reportHtml(`<table id="empty_notice">${tr('th', ceuHeaders)}<tr><td colspan="6">No records found</td></tr></table>`);

    await expect(reports.getOneToOneReport(memberParams)).resolves.toMatchObject({ rows: [] });
    await expect(reports.getCeuReport(memberParams)).resolves.toMatchObject({ rows: [] });
  });

  it('enforces strict header checks and supports lenient header remapping on personal reports', async () => {
    const { reports: strictReports, reportHtml: strictHtml } = setup({ strictValidation: true });
    strictHtml(table('drifted', ['Jane Private Example', ...oneToOneHeaders.slice(1)]));
    const failed = strictReports.getOneToOneReport(memberParams);
    await expect(failed).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(failed).rejects.not.toThrow('Jane Private Example');

    const { reports: lenientReports, reportHtml: lenientHtml } = setup({ strictValidation: false });
    const reordered = ['PALMS Status', 'Date', 'Met with', 'Initiated by', 'Location', 'Topics'];
    lenientHtml(table('reordered', reordered, ['Approved', '03/01/2026', 'Fixture Peer', 'Fixture Member', 'Office', 'Referrals']));
    await expect(lenientReports.getOneToOneReport(memberParams)).resolves.toMatchObject({
      rows: [{ date: '03/01/2026', metWith: 'Fixture Peer', palmsStatus: 'Approved' }],
    });
  });
});
