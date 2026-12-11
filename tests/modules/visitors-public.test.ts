import { describe, expect, it, vi } from 'vitest';
import { ApiTransport } from '../../src/core/api-transport.js';
import { BniHttpError, BniWriteNotAllowedError } from '../../src/core/errors.js';
import { PublicModule } from '../../src/modules/public.js';
import type { PublicChapterPin, PublicInvitationRequest } from '../../src/modules/public.js';
import { VisitorsModule } from '../../src/modules/visitors.js';
import { coreProfileContent } from '../fixtures/profile.js';

const apiOrigin = 'https://api.example.test';
const registrationPath = '/visitor/v1/admin/visitor-registration';
const signupPath = '/visitor/v1/visitor-signup/registration';
const criteria = { filter: { placeholder: ['fixture'] } };
const fixtureContent = { fixture: true };
const envelope = (content: unknown) => ({ content, metaData: { fixture: 'metadata' } });
const fixtureResponse = envelope(fixtureContent);

function visitorFixture(allowWrites = false, content: unknown = fixtureContent) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json(envelope(content)));
  const api = new ApiTransport({ fetch, allowWrites, apiBaseUrl: apiOrigin });
  const token = crypto.randomUUID();
  const getToken = vi.spyOn(api.auth, 'getValidAccessToken').mockResolvedValue(token);
  return { api, fetch, getToken, token, visitors: new VisitorsModule(api) };
}

const org = { id: 1, name: 'Fixture Organization' };
const language = { languageId: 1, localeCode: 'en-GG', descriptionKey: 'fixture.language', languageOrientation: null };
const portalAddress = { addressLine1: '', addressLine2: '', city: '', county: '', countryId: '1', postcode: '', state: '' };
const portalProfile = {
  restricted: false, id: 1, uuid: 'fixture-user', username: 'fixture-user', socialNetworks: [], history: [],
  profile: {
    gdprOptIn: false,
    details: {
      titleId: null, firstName: 'Fixture', lastName: 'Member', companyName: '', suffix: '', gender: null,
      taxReference: null, registeredTaxOffice: null, languageId: 1,
    },
    contact: {
      emailAddress: 'member@example.test', phoneNumber: '', directNumber: null, homeNumber: null,
      mobileNumber: null, pagerNumber: null, voicemailNumber: null, tollfreeNumber: null, faxNumber: '', websiteUrl: '',
    },
    address: { main: portalAddress, billing: portalAddress },
  },
};
const chapterDetail = {
  id: 1, name: 'Fixture Chapter', phoneNumber: '', meetingDay: 'Monday', meetingTime: '09:00', locationName: '',
  addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', country: 'ZZ', countryId: 1,
  region: 1, regionName: 'Fixture Region', countryName: 'Fixture Country', directions: '', totalMemberCount: 0,
  chapterUrl: 'https://chapter.example.test', visitChapterUrl: '', chapterText: '', categoryVersion: 1,
  onlineApplicationsEnabled: false, timezone: { id: 1, zoneId: 'UTC', offset: '+00:00' },
  streamlineRenewalsEnabled: false, language, defaultLanguage: language, onlineMeetingLink: '',
  meetingType: 'IN_PERSON', chapterType: 'CHAPTER', crossChapterSearch: false, meetingTypeText: 'In person',
  meetingTypeToken: 'fixture.meetingtype', meetingDuration: 60,
};

describe('VisitorsModule', () => {
  it.each<[(visitors: VisitorsModule) => Promise<unknown>, string, unknown?]>([
    [v => v.listCountries('member'), '/visitor/v1/member/availableorg/countries', { countries: [org] }],
    [v => v.listCountries('admin'), '/visitor/v1/admin/orgmenuaccess/countries', { countries: [org] }],
    [v => v.listRegions('country-fixture', 'member'), '/visitor/v1/member/availableorg/country/country-fixture/regions', { regions: [org] }],
    [v => v.listRegions('country-fixture', 'admin'), '/visitor/v1/admin/orgmenuaccess/country/country-fixture/allregions', { regions: [org] }],
    [v => v.listChapters('region-fixture', 'member'), '/visitor/v1/member/availableorg/region/region-fixture/chapters', { chapters: [org] }],
    [v => v.listChapters('region-fixture', 'admin'), '/visitor/v1/admin/orgmenuaccess/region/region-fixture/allchapters', { chapters: [org] }],
    [v => v.getPortalProfile(), '/core-api/portal/profile', portalProfile],
    [v => v.getMemberProfile(), '/core-api/profile', coreProfileContent],
    [v => v.getChapterDetail('chapter-fixture'), '/core-api/chapter-detail?chapter-id=chapter-fixture', chapterDetail],
    [v => v.getVisitor('visitor/fixture'), `${registrationPath}/visitor%2Ffixture`],
    [v => v.getSignupRegistration('visitor-fixture'), `${signupPath}/visitor-fixture`],
    [v => v.listTitles(), '/core-api/data/titles'],
    [v => v.listLanguages(), '/core-api/data/languages', [{ id: 1, token: 'fixture.language' }]],
    [v => v.listReferenceCountries(), '/core-api/data/countries', [{ id: 1, token: 'fixture.country', countryCode: 'ZZ' }]],
    [v => v.getTranslations('en-GG'), '/visitor/v1/translations?locale=en-GG', { translations: { fixture: 'Fixture' } }],
    [v => v.getCategories('country-fixture', 'en-GG'), '/core-api/categories/primarySecondary/countryversion?countryId=country-fixture&locale=en-GG'],
    [v => v.listVisitorSubtypes(), '/visitor/v1/visitor-subtype'],
    [v => v.getLanguage('en-GG'), '/core-api/public/languages/en-GG', language],
    [v => v.getInvitedBy('chapter-fixture'), '/visitor/v1/visitor-chapter/invited-by?chapter_id=chapter-fixture'],
    [v => v.getMenuAccessForChapter('chapter-fixture'), '/visitor/v1/admin/menuaccessforchapter?chapter_id=chapter-fixture',
      { countries: [], regions: [], chapters: [] }],
  ])('sends an authenticated GET for %s at %s', async (invoke, path, content = fixtureContent) => {
    const { visitors, fetch, getToken, token } = visitorFixture(false, content);

    await expect(invoke(visitors)).resolves.toEqual(envelope(content));
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe(`${apiOrigin}${path}`);
    expect(init?.method).toBe('GET');
    expect(getToken).toHaveBeenCalledExactlyOnceWith('visitor');
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${token}`);
  });

  it('allows an identity session override for read-only POST searches', async () => {
    const { visitors, api, fetch, getToken } = visitorFixture();
    const post = vi.spyOn(api, 'post');

    await expect(visitors.searchVisitors(criteria)).resolves.toEqual(fixtureResponse);
    await expect(visitors.searchCrossChapterVisitors('chapter-fixture', criteria, { portal: 'identity' }))
      .resolves.toEqual(fixtureResponse);

    expect(post).toHaveBeenNthCalledWith(1, `${registrationPath}/search`, expect.objectContaining({
      portal: 'visitor', isWrite: false, body: criteria,
    }));
    expect(post).toHaveBeenNthCalledWith(2, '/visitor/v1/visitor-chapter/cross-chapter/search', expect.objectContaining({
      portal: 'identity', isWrite: false, query: { chapter_id: 'chapter-fixture' }, body: criteria,
    }));
    expect(getToken.mock.calls).toEqual([['visitor'], ['identity']]);
    expect(fetch.mock.calls.map(([url, init]) => [String(url), init?.method, JSON.parse(String(init?.body))])).toEqual([
      [`${apiOrigin}${registrationPath}/search`, 'POST', criteria],
      [`${apiOrigin}/visitor/v1/visitor-chapter/cross-chapter/search?chapter_id=chapter-fixture`, 'POST', criteria],
    ]);
  });

  it('bypasses the session for meeting formats and disallowed dates only', async () => {
    const { visitors, api, fetch, getToken } = visitorFixture();
    const get = vi.spyOn(api, 'get');
    const query = { month: 4, year: 2099, locale: 'en-GG' };

    await visitors.getMeetingFormat('chapter-fixture', query);
    fetch.mockResolvedValueOnce(Response.json(envelope({ disallowedDates: [] })));
    await visitors.getDisallowedDates('chapter-fixture', { portal: 'identity' });

    expect(get).toHaveBeenNthCalledWith(1, '/core-api/public/chapters/chapter-fixture/meeting-format', expect.objectContaining({
      portal: 'visitor', excludeAuth: true, query,
    }));
    expect(get).toHaveBeenNthCalledWith(2, '/member-api/chapter/chapter-fixture/meetings/disalloweddates', expect.objectContaining({
      portal: 'identity', excludeAuth: true,
    }));
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      `${apiOrigin}/core-api/public/chapters/chapter-fixture/meeting-format?month=4&year=2099&locale=en-GG`,
      `${apiOrigin}/member-api/chapter/chapter-fixture/meetings/disalloweddates`,
    ]);
    expect(getToken).not.toHaveBeenCalled();
    for (const [, init] of fetch.mock.calls) expect(new Headers(init?.headers).has('Authorization')).toBe(false);
  });

  const registration = { email: 'visitor@example.test', id: 'visitor-fixture', field: 'fixture' };
  const attendance = [{ fixture: 'attendance' }];
  const idList = [registration.id, 'second-fixture'];
  const credentials = { fixture: 'opaque-field' };

  it.each<{
    invoke: (visitors: VisitorsModule) => Promise<unknown>;
    method: 'post' | 'put' | 'delete';
    path: string;
    body: unknown;
    responseContent?: unknown;
  }>([
    { invoke: v => v.createVisitor(registration, 'VISITOR@example.test'),
      method: 'post', path: '/visitor/v1/member/visitor-registration', body: registration },
    { invoke: v => v.createVisitor(registration, 'other@example.test'),
      method: 'post', path: registrationPath, body: registration },
    { invoke: v => v.updateVisitor(registration),
      method: 'put', path: `${registrationPath}/visitor-fixture`, body: registration },
    { invoke: v => v.updateSignupRegistration(registration.id, registration),
      method: 'put', path: `${signupPath}/visitor-fixture`, body: registration },
    { invoke: v => v.deleteVisitor(registration.id),
      method: 'delete', path: registrationPath, body: { idList: [registration.id] } },
    { invoke: v => v.deleteVisitor(idList),
      method: 'delete', path: registrationPath, body: { idList } },
    { invoke: v => v.markAttended(attendance),
      method: 'put', path: `${registrationPath}/mark-attended`, body: { putMarkAttendanceRequestList: attendance } },
    { invoke: v => v.updateStatus(idList),
      method: 'put', path: `${registrationPath}/update-marking-status`, body: { idList },
      responseContent: [{ id: registration.id, markingAttendedStatus: 'COMPLETE' }] },
    { invoke: v => v.updateCredentials(credentials),
      method: 'put', path: '/core-api/portal/credentials', body: credentials },
  ])('guards and sends $method $path with its original payload', async ({
    invoke, method, path, body, responseContent = fixtureContent,
  }) => {
    const readOnly = visitorFixture();
    await expect(invoke(readOnly.visitors)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(readOnly.fetch).not.toHaveBeenCalled();
    expect(readOnly.getToken).not.toHaveBeenCalled();

    const { api, visitors, fetch, getToken } = visitorFixture(true, responseContent);
    const request = vi.spyOn(api, method);
    await expect(invoke(visitors)).resolves.toEqual(envelope(responseContent));
    expect(request).toHaveBeenCalledExactlyOnceWith(path, expect.objectContaining({ body, isWrite: true, portal: 'visitor' }));
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe(`${apiOrigin}${path}`);
    expect(init?.method).toBe(method.toUpperCase());
    expect(JSON.parse(String(init?.body))).toEqual(body);
    expect(getToken).toHaveBeenCalledExactlyOnceWith('visitor');
  });
});

const publicPath = '/wp-admin/admin-ajax.php';
const publicOrigin = 'https://finder.example.test';
const point = { lat: 0, lng: '-0.25' };

function publicFixture(response: Response) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
  return { finder: new PublicModule({ fetch, baseUrl: publicOrigin, timeoutMs: 500 }), fetch };
}

describe('PublicModule', () => {
  it('posts chapter filters as a URL-encoded form and returns the chapter list HTML', async () => {
    const html = '<section>fixture chapters</section>';
    const { finder, fetch } = publicFixture(new Response(html));

    await expect(finder.findChapters({ ...point, meeting_type: 'ph', include_coregroups: 'TRUE', orderBy: 'desc' }))
      .resolves.toBe(html);
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe(`${publicOrigin}${publicPath}`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', signal: expect.any(AbortSignal) });
    expect(init?.body).toBeInstanceOf(URLSearchParams);
    expect(Object.fromEntries(init?.body as URLSearchParams)).toEqual({
      action: 'chapter_details', lat: '0', lng: '-0.25', l: 'en',
      meeting_type: 'ph', include_coregroups: 'TRUE', orderBy: 'desc',
    });
    const headers = new Headers(init?.headers);
    expect(headers.has('Authorization')).toBe(false);
    expect(headers.has('Cookie')).toBe(false);
  });

  const pin: PublicChapterPin = {
    id_chapter: 'chapter-fixture', chapter_name: 'Fixture Chapter', address: 'fixture address',
    latitude: point.lat, longitude: point.lng, meetingType: 'IN_PERSON', membercount: 0, meetingTime: 'fixture time',
  };

  it.each([
    ['searchChapters', { action: 'search_chapters', lat: '0', lng: '-0.25' }],
    ['locateChapters', { action: 'chapter_details', lat: '0', lng: '-0.25', meeting_type: 'all',
      include_coregroups: 'FALSE', orderBy: 'dist' }],
  ] as const)('posts the %s coordinates as multipart form data', async (method, form) => {
    const result = { status: 200, message: [pin] };
    const { finder, fetch } = publicFixture(Response.json(result));

    await expect(finder[method](point)).resolves.toEqual(result);
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe(`${publicOrigin}${publicPath}`);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(FormData);
    expect(Object.fromEntries(init?.body as FormData)).toEqual(form);
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
  });

  it('gets chapter details using the exact chapterID query key and preserves HTML', async () => {
    const html = '<table id="chapterMembersTable"></table>';
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(html));

    await expect(new PublicModule({ fetch }).getChapter('fixture&record')).resolves.toBe(html);
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe(`https://www.bni.com${publicPath}?action=get_chapter&chapterID=fixture%26record`);
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
  });

  it('looks up profession suggestions with the observed locale', async () => {
    const html = '<li>Fixture profession</li>';
    const { finder, fetch } = publicFixture(new Response(html));
    await expect(finder.searchProfession('fixture & test')).resolves.toBe(html);
    expect(String(fetch.mock.calls[0]?.[1]?.body)).toBe('action=search_profession&locale=en&profession=fixture+%26+test');
  });

  it('returns the IP country response from the action-only form', async () => {
    const result = { country_code: 'ZZ' };
    const { finder, fetch } = publicFixture(new Response(JSON.stringify(result)));
    await expect(finder.lookupCountry()).resolves.toEqual(result);
    expect(String(fetch.mock.calls[0]?.[1]?.body)).toBe('action=ip_lookup_country');
  });

  it('preserves invitation form names and passes the calendar handle to the event action', async () => {
    const invitation = {
      referrer: publicOrigin, title: 'Fixture Chapter', first_name: 'FIRST_FIXTURE', last_name: 'LAST_FIXTURE',
      email_address: 'visitor@example.test', accept_pp_tos: 'true', search: 'fixture address', g_lat: '0', g_long: '0',
      prosearch: 'fixture profession', pri_cat_id: 'primary-fixture', sec_cat_id: 'secondary-fixture',
      phoneCountryCode: '', number: '', bnic_chapter_id: 'chapter-fixture', membercount: '0',
      bnic_chapter_name: 'Fixture Chapter', bnic_chapter_lat: '0', bnic_chapter_long: '0',
      visit_date: '2099-04-01', meeeting_time: 'fixture time', meeting_type: 'IN_PERSON',
    } satisfies PublicInvitationRequest;
    const sent = { status: 'success', ics_id: crypto.randomUUID() };
    const event = { success: true, data: { content: {
      event: { title: 'Fixture Visit' },
      links: { url_office365: 'https://office.example.test', url_google: 'https://calendar.example.test' },
    } } };
    const { finder, fetch } = publicFixture(new Response(JSON.stringify(sent)));

    await expect(finder.sendInvitation(invitation)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();
    await expect(finder.sendInvitation(invitation, { allowWrites: true })).resolves.toEqual(sent);
    fetch.mockResolvedValueOnce(Response.json(event));
    await expect(finder.getVisitorEventData(sent.ics_id)).resolves.toEqual(event);
    const forms = fetch.mock.calls.map(([, init]) => Object.fromEntries(init?.body as URLSearchParams));
    expect(forms).toEqual([
      { ...invitation, action: 'send_invitation' }, { action: 'get_visitor_event_data', ics_id: sent.ics_id },
    ]);
  });

  it('propagates HTTP errors with their response bodies', async () => {
    const { finder } = publicFixture(new Response('fixture unavailable', { status: 503 }));
    await expect(finder.searchChapters(point)).rejects.toEqual(
      new BniHttpError(503, `${publicOrigin}${publicPath}`, 'POST', 'fixture unavailable'),
    );
  });
});
