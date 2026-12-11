import { describe, expect, it, vi } from 'vitest';
import { ApiTransport } from '../../src/core/api-transport.js';
import { BNI_PORTALS } from '../../src/core/config.js';
import type { BniPortal } from '../../src/core/config.js';
import { BniWriteNotAllowedError } from '../../src/core/errors.js';
import { LegacyTransport } from '../../src/core/legacy-transport.js';
import { MemoryTokenStore } from '../../src/core/token-store.js';
import { LegacyModule } from '../../src/modules/legacy.js';
import { SocialModule } from '../../src/modules/social.js';
import type { GroupSearchRequest } from '../../src/modules/social.js';

const fixtureId = 101;
const secondFixtureId = 102;
const page = { pageNumber: 0, pageSize: 10 };
const groupPage = { page: 0, no_of_records: 24 };
const groupFilters: GroupSearchRequest = {
  ...groupPage,
  title_desciption: 'false',
  topics: 'false',
  creator: 'false',
  sort_by: 'recent',
  keywords: 'fixture',
};
const testimonialFilters = { ...page, filterBy: 'displayonpage' };
const groupsPath = '/groups-api/groups/v1';
const connectionsPath = '/social-api/connections';
const testimonialsPath = '/social-api/testimonials';
const fixtureEmail = 'visitor+fixture@example.test';

async function makeApi(fetch: typeof globalThis.fetch, allowWrites = false) {
  const tokenStore = new MemoryTokenStore();
  for (const portal of BNI_PORTALS) {
    await tokenStore.set({
      accessToken: `fixture-${portal}-access`,
      refreshToken: `fixture-${portal}-refresh`,
      expiresIn: 300,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    }, portal);
  }
  return new ApiTransport({ apiBaseUrl: 'https://api.example.test', tokenStore, allowWrites, fetch });
}

describe('SocialModule', () => {
  const sort = { sorted: false, unsorted: true, empty: true };
  const emptyPage = {
    content: [],
    pageable: { ...page, offset: 0, paged: true, unpaged: false, sort },
    empty: true,
    first: true,
    last: true,
    number: 0,
    numberOfElements: 0,
    size: page.pageSize,
    sort,
    totalElements: 0,
    totalPages: 0,
  };

  const reads = [
    { path: `${groupsPath}/all-groups`, portal: 'groups', method: 'POST', body: groupFilters,
      result: { groups: [], total_records: 0 }, run: (sdk: SocialModule) => sdk.groups.listAllGroups(groupFilters) },
    { path: `${groupsPath}/my-groups`, portal: 'groups', method: 'POST', body: groupFilters,
      result: { groups: [], total_records: 0 }, run: (sdk: SocialModule) => sdk.groups.listMyGroups(groupFilters) },
    { path: `${groupsPath}/user-groups`, portal: 'groups', method: 'POST', body: page, query: { userId: String(fixtureId) },
      result: { groups: [], total_records: 0 }, run: (sdk: SocialModule) => sdk.groups.listUserGroups(fixtureId, page) },
    { path: '/groups-api/groups/data/v1/remaining-groups', portal: 'groups',
      result: { remaining_allowed_groups: 3 }, run: (sdk: SocialModule) => sdk.groups.getRemainingGroups() },
    { path: `${groupsPath}/group/${fixtureId}/details`, portal: 'groups',
      result: { group: { id: fixtureId, name: 'Fixture group' } }, run: (sdk: SocialModule) => sdk.groups.getGroupDetails(fixtureId) },
    { path: `${groupsPath}/${fixtureId}/view-participants`, portal: 'groups', method: 'POST', body: groupPage,
      result: { group_participants: [], group_name: 'Fixture group', total_records: 0 },
      run: (sdk: SocialModule) => sdk.groups.listParticipants(fixtureId, groupPage) },
    { path: `${groupsPath}/${fixtureId}/topics`, portal: 'groups', method: 'POST',
      body: { ...groupPage, sort_by: 'recent', topic_keyword_search: '', topic_id: null },
      result: { topics: [], total_records: 0 }, run: (sdk: SocialModule) => sdk.groups.listTopics(fixtureId, {
        ...groupPage, sort_by: 'recent', topic_keyword_search: '', topic_id: null,
      }) },
    { path: `${groupsPath}/topics/${fixtureId}/comments`, portal: 'groups', method: 'POST', body: groupPage,
      result: { comments: [], total_comments: 0 }, run: (sdk: SocialModule) => sdk.groups.listComments(fixtureId, groupPage) },
    { path: '/groups-api/groups/translations', portal: 'groups', query: { locale: 'en_US' },
      result: { translations: {} }, run: (sdk: SocialModule) => sdk.groups.getTranslations('en_US') },
    { path: `${connectionsPath}/connection-count`, portal: 'connections',
      result: { myConnections: 2, sentRequests: 1, receivedRequests: 0 },
      run: (sdk: SocialModule) => sdk.connections.getConnectionCount() },
    { path: `${connectionsPath}/v1/user-connections`, portal: 'connections',
      query: { pageNumber: '0', pageSize: '10', userId: String(fixtureId) },
      result: emptyPage, run: (sdk: SocialModule) => sdk.connections.listUserConnections(fixtureId, page) },
    { path: `${connectionsPath}/v1`, portal: 'connections',
      query: { pageNumber: '0', pageSize: '10', searchContacts: 'fixture + & /' },
      result: emptyPage,
      run: (sdk: SocialModule) => sdk.connections.listMyConnections({ ...page, searchContacts: 'fixture + & /' }) },
    { path: `${connectionsPath}/sent-requests`, portal: 'connections',
      result: [], run: (sdk: SocialModule) => sdk.connections.listSentRequests() },
    { path: `${connectionsPath}/received-requests`, portal: 'connections',
      result: [], run: (sdk: SocialModule) => sdk.connections.listReceivedRequests() },
    { path: '/social-api/translations', portal: 'connections', query: { locale: 'en_US' },
      result: { translations: {} }, run: (sdk: SocialModule) => sdk.connections.getTranslations('en_US') },
    { path: `${testimonialsPath}/v1/me`, portal: 'testimonials',
      result: { testimonialsReceived: 2, testimonialsGiven: 1, testimonialsRequests: 0 },
      run: (sdk: SocialModule) => sdk.testimonials.getTestimonialCounts() },
    { path: `${testimonialsPath}/v1/received`, portal: 'testimonials', method: 'POST', body: testimonialFilters,
      result: emptyPage, run: (sdk: SocialModule) => sdk.testimonials.listMyTestimonials(testimonialFilters) },
    { path: `${testimonialsPath}/v1/received-by-user`, portal: 'testimonials',
      method: 'POST', body: testimonialFilters, query: { userId: String(fixtureId) },
      result: emptyPage, run: (sdk: SocialModule) => sdk.testimonials.listReceivedByUser(fixtureId, testimonialFilters) },
    { path: `${testimonialsPath}/v1/given`, portal: 'testimonials', query: { pageNumber: '0', pageSize: '10' },
      result: emptyPage, run: (sdk: SocialModule) => sdk.testimonials.listGivenTestimonials(page) },
    { path: `${testimonialsPath}/v1/requests`, portal: 'testimonials', query: { pageNumber: '0', pageSize: '10' },
      result: emptyPage, run: (sdk: SocialModule) => sdk.testimonials.listPendingTestimonials(page) },
    { path: '/social-api/translations', portal: 'testimonials', query: { locale: 'en_US' },
      result: { translations: {} }, run: (sdk: SocialModule) => sdk.testimonials.getTranslations('en_US') },
  ] satisfies {
    path: string;
    portal: BniPortal;
    method?: 'POST';
    query?: Record<string, string>;
    body?: unknown;
    result: unknown;
    run: (sdk: SocialModule) => Promise<unknown>;
  }[];

  it.each(reads)('reads $path using the $portal portal with writes disabled', async ({
    path, portal, method, body, query, result, run,
  }) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ content: result }));
    const sdk = new SocialModule(await makeApi(fetch));
    await expect(run(sdk)).resolves.toEqual({ content: result });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [input, init] = fetch.mock.calls[0]!;
    const url = new URL(String(input));
    expect(url.pathname).toBe(path);
    expect(Object.fromEntries(url.searchParams)).toEqual(query ?? {});
    expect(init?.method).toBe(method ?? 'GET');
    expect(init?.body).toBe(body === undefined ? undefined : JSON.stringify(body));
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer fixture-${portal}-access`);
  });

  it('accepts independent overrides for the domain portals', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({
      content: { translations: {} },
    }));
    const sdk = new SocialModule(await makeApi(fetch), {
      groups: 'identity', connections: 'visitor', testimonials: 'groups',
    });
    await sdk.groups.getTranslations('en_US');
    await sdk.connections.getTranslations('en_US');
    await sdk.testimonials.getTranslations('en_US');
    expect(fetch.mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization'))).toEqual([
      'Bearer fixture-identity-access', 'Bearer fixture-visitor-access', 'Bearer fixture-groups-access',
    ]);
  });

  const groupDetails = {
    group_name: 'Fixture group', group_description: 'Fixture description', group_type: 1, access_type: 1, language: 1,
  };
  const invite = { invitee_contacts: [{ id: secondFixtureId }] };
  const topic = { topic_name: 'Fixture topic', topic_description: 'Fixture description' };
  const comment = { comment_description: 'Fixture comment' };
  const testimonial = { recommendationBody: 'Fixture recommendation' };

  const writes = [
    ['post', `${groupsPath}/add-group`, 'groups', { ...groupDetails, ...invite },
      (sdk: SocialModule) => sdk.groups.createGroup({ ...groupDetails, ...invite })],
    ['put', `${groupsPath}/edit-group/${fixtureId}`, 'groups', groupDetails,
      (sdk: SocialModule) => sdk.groups.editGroup(fixtureId, groupDetails)],
    ['post', `${groupsPath}/${fixtureId}/join-group`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.joinGroup(fixtureId, secondFixtureId), { 'invited-by': secondFixtureId }],
    ['post', `${groupsPath}/${fixtureId}/leave-group`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.leaveGroup(fixtureId)],
    ['delete', `${groupsPath}/${fixtureId}/delete`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.deleteGroup(fixtureId)],
    ['post', `${groupsPath}/${fixtureId}/change-owner/${secondFixtureId}`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.changeOwner(fixtureId, secondFixtureId)],
    ['post', `${groupsPath}/${fixtureId}/change-role`, 'groups', { participant_id: secondFixtureId, role: 'Moderator' },
      (sdk: SocialModule) => sdk.groups.changeRole(fixtureId, { participant_id: secondFixtureId, role: 'Moderator' })],
    ['delete', `${groupsPath}/${fixtureId}/participants/${secondFixtureId}`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.removeParticipant(fixtureId, secondFixtureId)],
    ['post', `${groupsPath}/${fixtureId}/invite-participants`, 'groups', invite,
      (sdk: SocialModule) => sdk.groups.inviteParticipants(fixtureId, invite)],
    ['post', `${groupsPath}/${fixtureId}/assign-role/owner`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.claimRole(fixtureId, 'owner')],
    ['post', `${groupsPath}/${fixtureId}/topics/create`, 'groups', topic,
      (sdk: SocialModule) => sdk.groups.createTopic(fixtureId, topic)],
    ['put', `${groupsPath}/topics/${fixtureId}/update`, 'groups', topic,
      (sdk: SocialModule) => sdk.groups.updateTopic(fixtureId, topic)],
    ['delete', `${groupsPath}/topics/${fixtureId}/delete`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.deleteTopic(fixtureId)],
    ['post', `${groupsPath}/topics/${fixtureId}/comments/create`, 'groups', comment,
      (sdk: SocialModule) => sdk.groups.createComment(fixtureId, comment)],
    ['put', `${groupsPath}/topics/comments/${fixtureId}/update`, 'groups', comment,
      (sdk: SocialModule) => sdk.groups.updateComment(fixtureId, comment)],
    ['delete', `${groupsPath}/topics/comments/${fixtureId}/delete`, 'groups', undefined,
      (sdk: SocialModule) => sdk.groups.deleteComment(fixtureId)],
    ['post', `${groupsPath}/${fixtureId}/report-comment`, 'groups', { comment_id: secondFixtureId, reason: 'fixture' },
      (sdk: SocialModule) => sdk.groups.reportComment(fixtureId, { comment_id: secondFixtureId, reason: 'fixture' })],
    ['post', `${connectionsPath}/`, 'connections', { userId: fixtureId, connectionReqBody: 'fixture' },
      (sdk: SocialModule) => sdk.connections.sendConnectionRequest({ userId: fixtureId, connectionReqBody: ' fixture ' })],
    ['put', `${connectionsPath}/${fixtureId}`, 'connections', { status: 'accept' },
      (sdk: SocialModule) => sdk.connections.acceptConnectionRequest(fixtureId)],
    ['put', `${connectionsPath}/${fixtureId}`, 'connections', { status: 'reject' },
      (sdk: SocialModule) => sdk.connections.declineConnectionRequest(fixtureId)],
    ['put', `${connectionsPath}/${fixtureId}`, 'connections', { status: 'ignore' },
      (sdk: SocialModule) => sdk.connections.ignoreConnectionRequest(fixtureId)],
    ['delete', `${connectionsPath}/delete/request/${fixtureId}`, 'connections', undefined,
      (sdk: SocialModule) => sdk.connections.cancelConnectionRequest(fixtureId)],
    ['delete', `${connectionsPath}/delete/connection/${fixtureId}`, 'connections', undefined,
      (sdk: SocialModule) => sdk.connections.removeConnection(fixtureId)],
    ['post', `${testimonialsPath}/${fixtureId}/give`, 'connections', testimonial,
      (sdk: SocialModule) => sdk.testimonials.createTestimonial(fixtureId, testimonial)],
    ['post', `${testimonialsPath}/${fixtureId}/request`, 'connections', testimonial,
      (sdk: SocialModule) => sdk.testimonials.requestTestimonial(fixtureId, testimonial)],
    ['post', `${testimonialsPath}/v1/${fixtureId}/give`, 'testimonials', testimonial,
      (sdk: SocialModule) => sdk.testimonials.fulfillTestimonialRequest(fixtureId, testimonial)],
    ['post', `${testimonialsPath}/v1/${fixtureId}/reject`, 'testimonials', {},
      (sdk: SocialModule) => sdk.testimonials.dismissTestimonialRequest(fixtureId, 'reject')],
    ['post', `${testimonialsPath}/v1/${fixtureId}/ignore`, 'testimonials', {},
      (sdk: SocialModule) => sdk.testimonials.dismissTestimonialRequest(fixtureId, 'ignore')],
    ['post', `${testimonialsPath}/v1/received/display`, 'testimonials',
      { connectionUser: String(fixtureId), hideTestimonialDisplay: 'false' },
      (sdk: SocialModule) => sdk.testimonials.approveTestimonial(fixtureId)],
    ['post', `${testimonialsPath}/v1/received/display`, 'testimonials',
      { connectionUser: String(fixtureId), hideTestimonialDisplay: 'true' },
      (sdk: SocialModule) => sdk.testimonials.setTestimonialDisplay(fixtureId, false)],
    ['post', `${testimonialsPath}/v1/received/${fixtureId}/delete`, 'testimonials', {},
      (sdk: SocialModule) => sdk.testimonials.deleteTestimonial(fixtureId)],
  ] satisfies [
    verb: 'post' | 'put' | 'delete',
    path: string,
    portal: BniPortal,
    body: unknown,
    run: (sdk: SocialModule) => Promise<unknown>,
    query?: Record<string, number>,
  ][];

  it.each(writes)('explicitly guards %s %s', async (...[verb, path, portal, body, run, query]) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const api = new ApiTransport({ fetch });
    const request = vi.spyOn(api, verb);

    await expect(run(new SocialModule(api))).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledExactlyOnceWith(path, expect.objectContaining({
      portal, isWrite: true, ...(body === undefined ? {} : { body }), ...(query ? { query } : {}),
    }));
  });

  it('sends opted-in mutations and preserves the wire envelope and handles empty responses', async () => {
    const result = { token: 'fixture-joined' };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ content: result }))
      .mockResolvedValueOnce(new Response(null));
    const sdk = new SocialModule(await makeApi(fetch, true));

    await expect(sdk.groups.joinGroup(fixtureId, secondFixtureId)).resolves.toEqual({ content: result });
    await expect(sdk.testimonials.createTestimonial(fixtureId, testimonial)).resolves.toBeUndefined();
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      `https://api.example.test${groupsPath}/${fixtureId}/join-group?invited-by=${secondFixtureId}`,
    );
    expect(fetch.mock.calls[1]?.[1]?.body).toBe(JSON.stringify(testimonial));
  });
});

describe('LegacyModule', () => {
  const baseUrl = 'https://web.example.test';
  const chapter = { countryId: '', regionId: fixtureId, chapterId: secondFixtureId };
  const invitation = {
    orgId: fixtureId, chapterId: secondFixtureId, emailFormSubmit: 'true', visitorTitle: '',
    visitorFName: 'Fixture', visitorLName: 'Visitor', visitorCompanyName: '',
    visitorEmail: fixtureEmail, messageBody: 'Fixture invitation',
  };
  const reads = [
    ['userInfo', (sdk: LegacyModule) => sdk.getUserInfo(), {
      firstName: 'Fixture', lastName: 'Member', userId: String(fixtureId), userBundle: 'fixture-user',
      currentDate: '01/01/2099', emailBlocked: false, translationUserToken: 'fixture-translation',
      uveUserLinkToken: 'fixture-link', verifiedUserToken: 'fixture-verified', checksum: 'fixture-checksum',
    }],
    ['loggedInUserLocale', (sdk: LegacyModule) => sdk.getLocale(), {
      loggedInUserLocale: 'en_US', loggedInUserShortDatformatForJs: 'mm/dd/yy',
    }],
    ['navMenu', (sdk: LegacyModule) => sdk.getNavMenu(), { menuJsonVO: [], message: null }],
    ['quickmenu', (sdk: LegacyModule) => sdk.getQuickMenu(), { accountNav: [] }],
    ['messagesViewMessageNavJson', (sdk: LegacyModule) => sdk.getMessageNav(), {
      link: '/fixture-messages', name: 'Fixture Messages', totalunread: 0, msgsub: [],
    }],
    ['messagesViewInboxJson', (sdk: LegacyModule) => sdk.listInboxMessages(), { aaData: [] }],
    ['messagesViewSentMessageJson', (sdk: LegacyModule) => sdk.listSentMessages(), { aaData: [] }],
    ['viewUpcomingEventsJson', (sdk: LegacyModule) => sdk.listUpcomingEvents(), { aaData: [] }],
    ['accordionViewNotifications', (sdk: LegacyModule) => sdk.getNotifications(), []],
    ['operationsHQCategoryTreeJsonVOJson', (sdk: LegacyModule) => sdk.getCategoryTree(fixtureId), { menuJsonVO: [] }, {
      regionId: String(fixtureId),
    }],
    ['emailVerificationCheck', (sdk: LegacyModule) => sdk.checkEmailVerification({
      searchByType: 'user', searchByEmail: fixtureEmail,
    }), { verified: true, blocked: false }, { searchByType: 'user', searchByEmail: fixtureEmail }],
    ['viewUserHistoryJson', (sdk: LegacyModule) => sdk.getUserHistory({ userId: fixtureId, categoryLevel: 2 }), { aaData: [] }, {
      userId: String(fixtureId), categoryLevel: '2', showOrigin: 'true',
    }],
    ['viewUserHistoryDetailJson', (sdk: LegacyModule) => sdk.getUserHistoryDetail(fixtureId), { aaData: [] }, {
      idUserHistory: String(fixtureId),
    }],
    ['checkTranslator', (sdk: LegacyModule) => sdk.checkTranslator(), { message: 'false' }],
  ] satisfies [path: string, run: (sdk: LegacyModule) => Promise<unknown>, payload: unknown, query?: Record<string, string>][];

  it.each(reads)('reads %s using cookie-authenticated AJAX', async (...[path, run, payload, query]) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(payload));
    const legacy = new LegacyTransport({ webBaseUrl: baseUrl, fetch });
    legacy.cookieJar.setCookie('JSESSIONID', 'fixture-session');
    await expect(run(new LegacyModule(legacy))).resolves.toEqual(payload);

    const [input, init] = fetch.mock.calls[0]!;
    const url = new URL(String(input));
    expect(url.pathname).toBe(`/web/secure/${path}`);
    expect(url.searchParams.get('_')).toMatch(/^\d+$/);
    url.searchParams.delete('_');
    expect(Object.fromEntries(url.searchParams)).toEqual(query ?? {});
    expect(init?.method).toBe('GET');
    const headers = new Headers(init?.headers);
    expect(headers.get('Cookie')).toBe('JSESSIONID=fixture-session');
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
  });

  it('posts the filter menu and visitor recipient search as read-only forms', async () => {
    const filter = { ...chapter, orgSubClasses: '1,2,3', url: '/web/secure/fixture' };
    const visitorFilter = {
      emailFormSubmit: 'true', chapterId: secondFixtureId, regionId: fixtureId,
      filterByEnteredAfter: '1/1/2001', filterByEnteredBefore: '1/12/2001',
    };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ menuJsonVO: [] }))
      .mockResolvedValueOnce(Response.json({ messageRecipients: '' }));
    const sdk = new LegacyModule(new LegacyTransport({ webBaseUrl: baseUrl, fetch }));

    await expect(sdk.getFilterMenu(filter)).resolves.toEqual({ menuJsonVO: [] });
    await expect(sdk.listVisitorEmailRecipients(visitorFilter)).resolves.toEqual({ messageRecipients: '' });
    const paths = ['filterMenu', 'operationsChapterEmailVisitorsJson'];
    for (const [i, form] of [filter, visitorFilter].entries()) {
      const [input, init] = fetch.mock.calls[i]!;
      expect(String(input)).toBe(`${baseUrl}/web/secure/${paths[i]}`);
      expect(init?.method).toBe('POST');
      expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual(
        Object.fromEntries(Object.entries(form).map(([key, value]) => [key, String(value)])),
      );
      expect(new Headers(init?.headers).get('Content-Type')).toBe('application/x-www-form-urlencoded;charset=UTF-8');
    }
  });

  it('uses the non-AJAX URLs for build details, chapter news, and keepalive', async () => {
    const buildDetails = {
      browserPolicyToken: 'fixture.browser', browserPolicyUrl: 'https://docs.example.test/browser',
      buildDate: '2099-01-01', buildVersion: 'fixture', copyrightToken: 'fixture.copyright',
      helpUrl: 'https://docs.example.test/help', helpUrlToken: 'fixture.help', privacyText: 'Fixture privacy',
      privacyToken: 'fixture.privacy', releaseVersion: 'fixture', tou: 'Fixture terms', touToken: 'fixture.terms',
    };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json(buildDetails))
      .mockResolvedValueOnce(Response.json({ message: null }))
      .mockResolvedValueOnce(new Response('<meta http-equiv="refresh" content="0;url=/web/">'));
    const sdk = new LegacyModule(new LegacyTransport({ webBaseUrl: baseUrl, fetch }));

    await expect(sdk.getBuildDetails()).resolves.toEqual(buildDetails);
    await expect(sdk.getChapterNews()).resolves.toEqual({ message: null });
    await expect(sdk.keepalive()).resolves.toBeUndefined();
    expect(fetch.mock.calls.map(([input]) => String(input))).toEqual([
      `${baseUrl}/web/secure/buildDetails`,
      `${baseUrl}/web/secure/operationsChapterManageNews`,
      `${baseUrl}/web/secure/keepalive.jsp`,
    ]);
    for (const [, init] of fetch.mock.calls) {
      expect(new Headers(init?.headers).has('X-Requested-With')).toBe(false);
    }
  });

  it.each([
    ['getHtml', (sdk: LegacyModule) => sdk.readMessage(fixtureId)],
    ['postFormHtml', (sdk: LegacyModule) => sdk.deleteInboxMessages([fixtureId])],
    ['postFormHtml', (sdk: LegacyModule) => sdk.deleteSentMessages([fixtureId])],
    ['postFormHtml', (sdk: LegacyModule) => sdk.emailMyChapter(chapter, fixtureEmail)],
    ['postFormJson', (sdk: LegacyModule) => sdk.sendVisitorInvitation(invitation)],
    ['postFormJson', (sdk: LegacyModule) => sdk.requestEmailVerification({ searchByType: 'user', searchById: fixtureId })],
  ] as const)('explicitly guards writes through %s', async (method, run) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const legacy = new LegacyTransport({ fetch });
    const request = vi.spyOn(legacy, method);
    await expect(run(new LegacyModule(legacy))).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.at(-1)).toEqual(expect.objectContaining({ isWrite: true }));
  });

  it('encodes message IDs and verification fields on enabled writes', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response('<p>Fixture</p>'))
      .mockResolvedValueOnce(new Response('<p>Fixture</p>'))
      .mockResolvedValueOnce(Response.json({ message: 'Sent' }));
    const sdk = new LegacyModule(new LegacyTransport({ webBaseUrl: baseUrl, allowWrites: true, fetch }));

    await sdk.deleteInboxMessages([fixtureId, secondFixtureId]);
    await sdk.deleteSentMessages([fixtureId]);
    await expect(sdk.requestEmailVerification({
      searchByType: 'individual', searchById: fixtureId, searchByOrgId: secondFixtureId,
    })).resolves.toEqual({ message: 'Sent' });
    expect(fetch.mock.calls.map(([input]) => new URL(String(input)).pathname)).toEqual([
      '/web/secure/deleteInboxMessage', '/web/secure/deleteSentMessage', '/web/secure/requestEmailVerification',
    ]);
    expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual(['POST', 'POST', 'POST']);
    const forms = fetch.mock.calls.map(([, init]) => new URLSearchParams(String(init?.body)));
    expect(forms[0]?.getAll('msgId')).toEqual([String(fixtureId), String(secondFixtureId)]);
    expect(forms[1]?.getAll('msgId')).toEqual([String(fixtureId)]);
    expect(Object.fromEntries(forms[2]!)).toEqual({
      searchByType: 'individual', searchById: String(fixtureId), searchByOrgId: String(secondFixtureId),
    });
  });
});
