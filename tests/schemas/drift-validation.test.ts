import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { ApiTransport } from '../../src/core/api-transport.js';
import { BniSchemaValidationError } from '../../src/core/errors.js';
import { LegacyTransport } from '../../src/core/legacy-transport.js';
import { DashboardModule } from '../../src/modules/dashboard.js';
import { LegacyModule } from '../../src/modules/legacy.js';
import { MembersModule } from '../../src/modules/members.js';
import { PublicModule } from '../../src/modules/public.js';
import { SearchModule } from '../../src/modules/search.js';
import { SocialModule } from '../../src/modules/social.js';
import { VisitorsModule } from '../../src/modules/visitors.js';

const privateValue = 'fixture-private-value@example.test';
const privateKey = 'fixture-private-dictionary-key';

function modules(payload: unknown, strictValidation?: boolean) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(payload));
  const options = { fetch, strictValidation };
  const api = new ApiTransport(options);
  vi.spyOn(api.auth, 'getValidAccessToken').mockResolvedValue('fixture-token');
  const legacy = new LegacyTransport(options);
  return {
    dashboard: new DashboardModule(api, legacy),
    members: new MembersModule(api),
    search: new SearchModule(api),
    visitors: new VisitorsModule(api),
    social: new SocialModule(api),
    legacy: new LegacyModule(legacy),
    public: new PublicModule(options),
  };
}

const navNode = { id: 1, text: 'Menu', link: '/', displayOrder: 0, hide: false, tab: true, tile: null, sub: [] };
const completedProfile = {
  uuid: 'fixture-member',
  personalDetailsScore: 80,
  personalDetailsMissing: [],
  professionalDetailsScore: 50,
  professionalDetailsMissing: ['website'],
  myBioScore: 0,
  myBioMissing: [],
};
const searchRequest = { concept_id: 1, page_no: 1, per_page: 10 } as const;
const searchResult = {
  first_name: 'Fixture', last_name: 'Member', chapter_name: 'Chapter', company_name: 'Company',
  category: 'Category', city: 'City', profile_image_id: 'image-fixture', user_id: 1, connected: false,
  speciality: 'Speciality', requested_speciality: '',
};
const advancedSearch = { search_results: [searchResult], total_results: 1, total_pages: 1 };
const menuAccess = {
  countries: [{ id: 1, name: 'Country' }],
  regions: [{ id: 2, parent_id: 1, name: 'Region' }],
  chapters: [{ id: 3, parent_id: 2, name: 'Chapter', allowed_actions: ['ADD_REGISTRATION'] }],
};
const row = ['<input />', 'Correspondent', 'Subject', 'Date'];
const event = {
  event: { title: 'Fixture visit' },
  links: { url_office365: 'https://office.example.test', url_google: 'https://calendar.example.test' },
};
const coordinates = { lat: 0, lng: '-0.25' };
const pin = {
  id_chapter: 'fixture-chapter', chapter_name: 'Chapter', address: 'Address',
  latitude: 0, longitude: '-0.25', meetingType: 'IN_PERSON', membercount: '12', meetingTime: 'Morning',
};

interface DriftCase {
  name: string;
  endpoint: string;
  valid: object;
  drifted: object;
  issuePath: string;
  run: (sdk: ReturnType<typeof modules>) => Promise<unknown>;
}

const cases: DriftCase[] = [
  {
    name: 'dashboard recursive menu',
    endpoint: '/member-api/v2/nav-menu',
    valid: { content: { ...navNode, sub: [{ ...navNode, newChildField: true }] }, metaData: { version: 2 } },
    drifted: { content: { ...navNode, sub: [{ ...navNode, id: privateValue }] } },
    issuePath: 'content.sub.0.id',
    run: sdk => sdk.dashboard.getNavMenu(),
  },
  {
    name: 'members required field',
    endpoint: '/member-api/v2/profile-complete',
    valid: { content: completedProfile },
    drifted: { content: { ...completedProfile, uuid: undefined, unsafeDetail: privateValue } },
    issuePath: 'content.uuid',
    run: sdk => sdk.members.getProfileComplete({ uuId: privateValue }),
  },
  {
    name: 'search numeric pagination',
    endpoint: '/connect-search-api/search/member/advanced',
    valid: { content: advancedSearch },
    drifted: { content: { ...advancedSearch, total_results: '1', unsafeDetail: privateValue } },
    issuePath: 'content.total_results',
    run: sdk => sdk.search.searchMembersAdvanced(searchRequest),
  },
  {
    name: 'search missing envelope',
    endpoint: '/member-api/cross-chapter-search',
    valid: { content: { results: [{ idUser: 1, firstName: 'Fixture', lastName: 'Member' }] } },
    drifted: { results: [], unsafeDetail: privateValue },
    issuePath: 'content',
    run: sdk => sdk.search.searchCrossChapter({
      company: '', firstName: 'Fixture', lastName: '', includeMe: false, pageNumber: 1, pageSize: 10,
    }),
  },
  {
    name: 'visitor menu array',
    endpoint: '/visitor/v1/admin/menuaccessforchapter',
    valid: { content: menuAccess },
    drifted: { content: { ...menuAccess, chapters: null, unsafeDetail: privateValue } },
    issuePath: 'content.chapters',
    run: sdk => sdk.visitors.getMenuAccessForChapter(3),
  },
  {
    name: 'visitor opaque content envelope',
    endpoint: '/visitor/v1/admin/visitor-registration/search',
    valid: { content: { newResultField: [] } },
    drifted: { metaData: { unsafeDetail: privateValue } },
    issuePath: 'content',
    run: sdk => sdk.visitors.searchVisitors({}),
  },
  {
    name: 'social groups collection',
    endpoint: '/groups-api/groups/v1/user-groups',
    valid: { content: { groups: [], total_records: 0 } },
    drifted: { content: { groups: { unsafeDetail: privateValue }, total_records: 0 } },
    issuePath: 'content.groups',
    run: sdk => sdk.social.groups.listUserGroups(1, { pageNumber: 0, pageSize: 10 }),
  },
  {
    name: 'social connections count',
    endpoint: '/social-api/connections/connection-count',
    valid: { content: { myConnections: 4, sentRequests: 2, receivedRequests: 0 } },
    drifted: { content: { myConnections: privateValue, sentRequests: 2, receivedRequests: 0 } },
    issuePath: 'content.myConnections',
    run: sdk => sdk.social.connections.getConnectionCount(),
  },
  {
    name: 'social testimonials nested page',
    endpoint: '/social-api/testimonials/v1/given',
    valid: { content: { content: [], totalPages: 0 } },
    drifted: { content: { totalPages: 0, unsafeDetail: privateValue } },
    issuePath: 'content.content',
    run: sdk => sdk.social.testimonials.listGivenTestimonials({ pageNumber: 0, pageSize: 10 }),
  },
  {
    name: 'social translations dictionary',
    endpoint: '/social-api/translations',
    valid: { content: { translations: { greeting: 'Hello' } } },
    drifted: { content: { translations: { [privateKey]: { unsafeDetail: privateValue } } } },
    issuePath: 'content.translations.*',
    run: sdk => sdk.social.connections.getTranslations(privateValue),
  },
  {
    name: 'legacy table cell',
    endpoint: '/web/secure/messagesViewInboxJson',
    valid: { aaData: [row], futureFlag: true },
    drifted: { aaData: [['<input />', 'Correspondent', { unsafeDetail: privateValue }, 'Date']] },
    issuePath: 'aaData.0.2',
    run: sdk => sdk.legacy.listInboxMessages(),
  },
  {
    name: 'legacy top-level array',
    endpoint: '/web/secure/accordionViewNotifications',
    valid: [{ eventId: 1, notificationText: '<p>Fixture</p>', startDateinMillis: 123 }],
    drifted: { content: [{ unsafeDetail: privateValue }] },
    issuePath: '(root)',
    run: sdk => sdk.legacy.getNotifications(),
  },
  {
    name: 'public map pins',
    endpoint: '/wp-admin/admin-ajax.php',
    valid: { status: 200, message: [{ ...pin, distance: 5 }] },
    drifted: { status: 200, message: [{ ...pin, meetingTime: { unsafeDetail: privateValue } }] },
    issuePath: 'message.0.meetingTime',
    run: sdk => sdk.public.searchChapters(coordinates),
  },
  {
    name: 'public calendar envelope',
    endpoint: '/wp-admin/admin-ajax.php',
    valid: { success: true, data: { content: event } },
    drifted: { success: true, data: { ...event, unsafeDetail: privateValue } },
    issuePath: 'data.content',
    run: sdk => sdk.public.getVisitorEventData('fixture-id'),
  },
];

function serializedError(error: unknown): string {
  if (!(error instanceof Error)) throw new Error('Expected a validation error');
  return JSON.stringify({ ...error, message: error.message, stack: error.stack, cause: error.cause });
}

describe('SDK response validation', () => {
  it.each(cases)('preserves valid $name responses and additive fields', async ({ run, valid }) => {
    await expect(run(modules(valid))).resolves.toEqual(valid);
  });

  it.each(cases)('rejects $name drift with a sanitized issue path', async ({ run, drifted, endpoint, issuePath }) => {
    const request = run(modules(drifted));
    await expect(request).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(request).rejects.toMatchObject({
      endpoint,
      issues: [expect.objectContaining({ path: issuePath })],
    });
    const error = await request.catch(serializedError);
    expect(error).not.toContain(privateValue);
    expect(error).not.toContain(encodeURIComponent(privateValue));
    expect(error).not.toContain(privateKey);
    expect(error).not.toContain('unsafeDetail');
  });

  it.each(cases)('returns drifted $name responses in lenient mode', async ({ run, drifted }) => {
    await expect(run(modules(drifted, false))).resolves.toEqual(JSON.parse(JSON.stringify(drifted)));
  });

  it('retains typed response fields at each module boundary', async () => {
    const dashboard = await modules({ content: navNode }).dashboard.getNavMenu();
    const member = await modules({ content: completedProfile }).members.getProfileComplete();
    const search = await modules({ content: advancedSearch }).search.searchMembersAdvanced(searchRequest);
    const visitor = await modules({ content: menuAccess }).visitors.getMenuAccessForChapter(3);
    const social = await modules({ content: { myConnections: 4, sentRequests: 2, receivedRequests: 0 } })
      .social.connections.getConnectionCount();
    const legacy = await modules({ aaData: [row] }).legacy.listInboxMessages();
    const finder = await modules({ success: true, data: { content: event } }).public.getVisitorEventData('fixture-id');

    expectTypeOf<(typeof dashboard.content.sub)[number]['id']>().toEqualTypeOf<number>();
    expectTypeOf(member.content.personalDetailsScore).toEqualTypeOf<number>();
    expectTypeOf(search.content.search_results[0]!.connected).toEqualTypeOf<boolean>();
    expectTypeOf(visitor.content.chapters[0]!.allowed_actions).toEqualTypeOf<string[]>();
    expectTypeOf(social.content.myConnections).toEqualTypeOf<number>();
    expectTypeOf(legacy.aaData[0]).toEqualTypeOf<[string, string, string, string] | undefined>();
    expectTypeOf(finder.data.content.links.url_google).toEqualTypeOf<string>();
  });

  it('sanitizes parse failures on the public JSON route', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('<p>' + privateValue + '</p>'));
    const request = new PublicModule({ fetch }).lookupCountry();

    await expect(request).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(request).rejects.toMatchObject({
      endpoint: '/wp-admin/admin-ajax.php',
      issues: [{ path: '(root)', code: 'invalid_json', message: 'Expected valid JSON' }],
    });
    expect(await request.catch(serializedError)).not.toContain(privateValue);
  });
});
