import { describe, expect, it, vi } from 'vitest';
import { ApiTransport } from '../../src/core/api-transport.js';
import { BniDuplicateSlipError, BniWriteNotAllowedError } from '../../src/core/errors.js';
import { LegacyTransport } from '../../src/core/legacy-transport.js';
import { DashboardModule } from '../../src/modules/dashboard.js';
import { MembersModule } from '../../src/modules/members.js';
import type { BioUpdate, PrivacySettingsUpdate } from '../../src/modules/members.js';
import { SearchModule } from '../../src/modules/search.js';
import type { AdvancedSearchPayload, CrossChapterSearchRequest } from '../../src/modules/search.js';
import { SlipsModule } from '../../src/modules/slips.js';
import type {
  CeuSlipRequest, OneToOneSlipRequest, ReferralSlipRequest, TyfcbSlipRequest,
} from '../../src/modules/slips.js';
import { coreProfileContent } from '../fixtures/profile.js';

const apiBaseUrl = 'https://api.example.test';
const webBaseUrl = 'https://web.example.test';
const viewAs = { uuId: 'member-example+other', memberId: 'member-1' };
const success = { content: { responseMessage: 'Example response' } };

function setup(allowWrites = false) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json(success));
  const options = { apiBaseUrl, webBaseUrl, allowWrites, fetch };
  const api = new ApiTransport(options);
  const token = crypto.randomUUID();
  vi.spyOn(api.auth, 'getValidAccessToken').mockResolvedValue(token);
  const legacy = new LegacyTransport(options);

  function request(index = fetch.mock.calls.length - 1) {
    const call = fetch.mock.calls[index];
    if (!call) throw new Error(`Missing request at index ${index}`);
    const [input, init] = call;
    return {
      url: new URL(String(input)),
      method: init?.method,
      headers: new Headers(init?.headers),
      body: init?.body,
    };
  }

  return {
    dashboard: new DashboardModule(api, legacy),
    members: new MembersModule(api),
    slips: new SlipsModule(api, legacy),
    search: new SearchModule(api),
    fetch,
    request,
    token,
  };
}

describe('DashboardModule', () => {
  it('accepts omitted renewal identifiers and rejects non-string identifiers', async () => {
    const { dashboard, fetch } = setup();
    const content = {
      memberId: 1, renewalDueDate: null, mspStatus: false, countryId: 1, regionId: 2, chapterId: 3,
      chapterName: 'Fixture Chapter', renewNowEnabled: false, membershipStatus: null, clientIp: null,
      member: true, searchV2Enabled: false,
    };
    fetch.mockResolvedValueOnce(Response.json({ content })).mockResolvedValueOnce(Response.json({
      content: { ...content, encryptedIdMembership: 7, encryptedIdOrg: false },
    }));

    await expect(dashboard.getRenewalEligibility()).resolves.toEqual({ content });
    await expect(dashboard.getRenewalEligibility()).rejects.toMatchObject({
      name: 'BniSchemaValidationError',
      issues: [
        expect.objectContaining({ path: 'content.encryptedIdMembership', code: 'invalid_type' }),
        expect.objectContaining({ path: 'content.encryptedIdOrg', code: 'invalid_type' }),
      ],
    });
  });

  it('sends the timeframe as a header for stats and as a query parameter for graph stats', async () => {
    const { dashboard, fetch, request } = setup();
    const stats = {
      content: {
        tyfcbReceived: '0', tyfcbGiven: '10', referralsReceived: '1', referralsGiven: '2',
        visitors: '0', oneToOnes: '3', chapterEducationalUnits: '4', currencySymbol: '$',
      },
    };
    const graph = { content: {
      userId: 1, tyfcbGiven: [], tyfcbReceived: [], referralsGiven: [], referralsReceived: [],
      oneToOnes: [], visitors: [], ceu: [], scale: 'MONTH',
    } };
    fetch.mockResolvedValueOnce(Response.json(stats)).mockResolvedValueOnce(Response.json(graph));

    await expect(dashboard.getStats('SIX_MONTHS')).resolves.toEqual(stats);
    await dashboard.getGraphStats('LIFETIME');

    expect(request(0).url.href).toBe(`${apiBaseUrl}/member-api/v2/dashboard/stats`);
    expect(request(0).method).toBe('GET');
    expect(request(0).headers.get('timeframe_range')).toBe('SIX_MONTHS');
    expect(request(1).url.href).toBe(`${apiBaseUrl}/member-api/v2/dashboard/graph-stats?timeframe_range=LIFETIME`);
    expect(request(1).method).toBe('GET');
    expect(request(1).headers.has('timeframe_range')).toBe(false);
  });

  it('uses the Dashboard home endpoints with their individual query parameters', async () => {
    const { dashboard, fetch, request } = setup();
    for (const content of [
      coreProfileContent,
      {
        memberId: 1, renewalDueDate: null, mspStatus: false, countryId: 1, regionId: 2, chapterId: 3,
        chapterName: 'Fixture Chapter', encryptedIdMembership: null, encryptedIdOrg: null, renewNowEnabled: false,
        membershipStatus: null, clientIp: null, member: true, searchV2Enabled: false,
      },
      { userId: 1, showTYFCB: true, showOne2One: true, showReferral: true, showCEU: true },
      { permissionMap: {} },
      { id: 1, text: 'Fixture Menu', link: '/fixture', displayOrder: 0, hide: false, tab: false, tile: null, sub: [] },
      { inboxMessageCount: 0 },
      { chatbotUrl: 'https://chat.example.test', personalAiAvailable: false },
      {
        uuid: 'fixture-user', personalDetailsScore: 0, personalDetailsMissing: [], professionalDetailsScore: 0,
        professionalDetailsMissing: [], myBioScore: 0, myBioMissing: [],
      },
      { meetings: [], upcomingEventsRedirect: '/fixture-events' },
      { crossChapterEnabled: false },
    ]) fetch.mockResolvedValueOnce(Response.json({ content }));

    await dashboard.getCoreProfile();
    await dashboard.getRenewalEligibility('en_US');
    await dashboard.getFlags();
    await dashboard.checkPermissions(['menu.ope.chapter.visitors.manageregistrations', 'menu.reports.chapter.personalvp']);
    await dashboard.getNavMenu();
    await dashboard.getMessageInfo();
    await dashboard.getChatbotInfo();
    await dashboard.getProfileComplete(viewAs);
    await dashboard.getUpcomingMeetings('fr_FR');
    await dashboard.getCrossChapterEnabled('REFERRAL');

    const urls = [
      '/core-api/profile',
      '/member-api/v2/dashboard/renewal-eligibility?locale=en_US',
      '/member-api/v2/dashboard/dashboard-flags',
      '/member-api/v2/check-permission?permissions=menu.ope.chapter.visitors.manageregistrations%2Cmenu.reports.chapter.personalvp',
      '/member-api/v2/nav-menu',
      '/member-api/v2/message-info',
      '/member-api/v2/dashboard/chatbot-info',
      '/member-api/v2/profile-complete?uuId=member-example%2Bother&memberId=member-1',
      '/member-api/v2/dashboard/upcoming-meetings?locale=fr_FR',
      '/member-api/v2/dashboard/cross-chapter-enabled',
    ];
    urls.forEach((url, index) => {
      expect(request(index).url.href).toBe(`${apiBaseUrl}${url}`);
      expect(request(index).method).toBe('GET');
    });
    expect(request().headers.get('slip-type')).toBe('REFERRAL');
  });

  it('loads shortcuts and the legacy filter menu with writes disabled', async () => {
    const { dashboard, fetch, request, token } = setup();
    const shortcuts = { content: { shortcutsMenus: [] } };
    const filter = { menuJsonVO: [] };
    fetch.mockResolvedValueOnce(Response.json(shortcuts)).mockResolvedValueOnce(Response.json(filter));

    const org = { countryId: 10, regionId: null, chapterId: 12 };
    await expect(dashboard.getShortcutMenu(org)).resolves.toEqual(shortcuts);
    await expect(dashboard.getFilterMenu()).resolves.toEqual(filter);

    expect(request(0).url.href).toBe(`${apiBaseUrl}/member-api/v2/dashboard/shortcut-menu`);
    expect(request(0).method).toBe('POST');
    expect(JSON.parse(String(request(0).body))).toEqual(org);
    expect(request(1).url.href).toBe(`${webBaseUrl}/web/secure/filterMenu`);
    expect(request(1).method).toBe('POST');
    expect(request(1).headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(request(1).headers.get('Content-Type')).toMatch(/^application\/x-www-form-urlencoded/);
    expect(Object.fromEntries(new URLSearchParams(String(request(1).body)))).toEqual({
      orgSubClasses: '1,2,3', countryId: '', regionId: '', chapterId: '', url: '/web/secure/home',
    });
  });
});

const bio: BioUpdate = {
  memberUserId: 1, memberWorkingOn: '', memberYearsInBusiness: '2', memberPreviousJobs: '',
  memberHobbiesInterests: '', memberCityResidence: '', memberCityYears: '', memberDesire: '',
  memberSomethingNoOneHereKnowsAboutMe: '', memberKeyToSuccess: '', memberCommercial1: '',
  memberCommercial2: '', memberGoals: 'Example goal', memberAccomplishments: '', memberInterests: '',
  memberNetworks: '', memberSkills: '', memberIdealReferral: '', memberTopProduct: '',
  memberTopProblemSolved: '', memberMyFavoriteBNIStory: '', memberMyIdealReferralPartner: '',
};

const privacy: PrivacySettingsUpdate = {
  userId: 1, memberShowBio: 'N', memberShowConnections: 'N', memberShowRecommendations: 'N',
  memberShowGallery: 'N', memberShowEmail: 'N', memberShowAddress: 'N',
  groupNotificationEmailPreference: 'N', emailPreferredCountry: 10, memberNotificationEmailAddress: 'user@example.test',
  memberForwardMailReceive: 'N', memberForwardMailSent: 'N', memberForwardConnectionRequests: 'N',
  memberForwardRecommendationRequests: 'N', memberOptOutOfOptionalEmails: 'N', memberShowPublicSites: 'N',
  memberShowPhoneNumberVisibility: 'N', memberShowMobileNumberVisibility: 'N',
  memberShowFaxVisibility: 'N', memberShowEmailPublicSites: 'N', memberShowWebsiteVisibility: 'N',
  memberShowSocialNetworkingLinksVisibility: 'N', memberGdprOptIn: 'N', shareRevenueData: 'N',
  memberShowAddressPublicSites: 'N', showMemberInNationalWebsite: null,
  memberShowTollFreeNumberVisibility: 'N', memberShowDirectNumberVisibility: 'N',
};

const address = { addressLine1: '', addressLine2: '', city: '', state: '', country: '', postcode: '' };
const memberHome = {
  userId: 1, title: null, displayName: 'Fixture Member', profileImageId: '', roleInfo: '', phoneNumber: '',
  home: null, directNumber: null, pagerNumber: null, voicemailNumber: null, tollfreeNumber: null, faxNumber: '',
  emailAddress: 'member@example.test', websiteUrl: '', networkLinks: {}, primaryCategory: '', secondaryCategory: '',
  requiredSpeciality: '', companyName: '', mobileNumber: null, business: '', keywords: '', firstName: 'Fixture',
  lastName: 'Member', suffix: null, userName: null, language: null, timezone: null,
  address: { ...address, countryName: '' }, billingAddress: null, displayAddressOnPublicProfile: null,
  quickCopyAddress: null, emailVerificationText: null, networkOptions: [], memberChapter: 'Fixture Chapter',
  memberChapterId: 1, mspStatus: false, titles: [], selectedTitle: null, ownProfile: true, memberId: 1,
  accountBlockedMessage: null, accountBlocked: false, canEditName: true, emailVerified: true, emailBlocked: false,
};
const addressUpdate = { userId: 1, billingSocialAddress: address, socialAddress: address };
const paymentUpdate = { userId: 1, renewalDueDate: '2026-12-01', selectedMembershipTerm: '12', autoRenewalOptedIn: false };
const galleryDelete = { actualImageObjectId: 'image-1', thumbImageObjectId: 'thumb-1', pictureGalleryId: 'gallery-1' };

describe('MembersModule', () => {
  it('preserves numeric bio durations, nullable text, and an omitted visibility flag', async () => {
    const { members, fetch } = setup();
    const content = {
      ...bio,
      memberYearsInBusiness: 7, memberCityYears: 4, memberWorkingOn: null, memberCommercial1: null,
      memberCommercial2: null, memberGoals: null, memberAccomplishments: null, memberInterests: null,
      memberNetworks: null, memberSkills: null, memberIdealReferral: null, memberTopProduct: null,
      memberTopProblemSolved: null, memberMyFavoriteBNIStory: null, memberMyIdealReferralPartner: null,
    };
    fetch.mockResolvedValueOnce(Response.json({ content })).mockResolvedValueOnce(Response.json({
      content: { ...content, memberGoals: undefined, memberCityYears: true, memberShowBio: 'false' },
    }));

    await expect(members.getBio()).resolves.toEqual({ content });
    await expect(members.getBio()).rejects.toMatchObject({
      name: 'BniSchemaValidationError',
      issues: [
        expect.objectContaining({ path: 'content.memberShowBio', code: 'invalid_type' }),
        expect.objectContaining({ path: 'content.memberCityYears', code: 'invalid_union' }),
        expect.objectContaining({ path: 'content.memberGoals', code: 'invalid_type' }),
      ],
    });
  });

  it('adds view-as parameters only to the applicable requests', async () => {
    const { members, fetch, request } = setup();
    const gallery = { imagesCount: 0, memberImageGalleryResponseSet: [] };
    for (const content of [
      coreProfileContent,
      memberHome,
      { ...memberHome, ownProfile: false },
      {},
      { ...bio, memberShowBio: false },
      { membershipTrainingDetailResponse: [] },
      gallery,
      gallery,
      { membershipDuration: '1 year' },
      {
        userId: 1, showBio: false, showConnections: false, showRecommendations: false, showGallery: false,
        showEmail: false, showAddress: false, showPaymentSetting: false, ownProfile: true,
        changeUserNameVisibility: false, userName: null,
      },
      {
        userId: 1, canViewBio: true, canEditProfile: true, showDirectorProfile: false, showPrivacySetting: true,
        showMembershipHistory: true, showMembershipDetails: true, canManageTrainingHistory: false,
      },
      { timezoneCoordInfoList: [{ timezone: 'UTC' }] },
    ]) fetch.mockResolvedValueOnce(Response.json({ content }));

    await members.getCoreProfile();
    await members.getHome();
    await members.getHome(viewAs);
    await members.getProfile(viewAs);
    await members.getBio({ memberId: viewAs.memberId });
    await members.getTrainings(viewAs);
    await members.getImageGallery();
    await members.getImageGallery(3, viewAs);
    await members.getMembershipDuration(viewAs);
    await members.getPrivacy();
    await members.getManagePrivacy();
    await members.getTimezones(viewAs);

    const urls = [
      '/core-api/profile',
      '/member-api/v2/home',
      '/member-api/v2/home?uuId=member-example%2Bother&memberId=member-1',
      '/member-api/v2/profile?uuId=member-example%2Bother&memberId=member-1',
      '/member-api/v2/bio?memberId=member-1',
      '/member-api/v2/membership-trainings/?uuId=member-example%2Bother&memberId=member-1',
      '/member-api/v2/image-gallery?noOfRecords=10',
      '/member-api/v2/image-gallery?noOfRecords=3&uuId=member-example%2Bother',
      '/member-api/v2/membership-duration?uuId=member-example%2Bother&memberId=member-1',
      '/member-api/v2/privacy',
      '/member-api/v2/manage-privacy',
      '/member-api/v2/timezones?map-id=1&uuId=member-example%2Bother',
    ];
    urls.forEach((url, index) => {
      expect(request(index).url.href).toBe(`${apiBaseUrl}${url}`);
      expect(request(index).method).toBe('GET');
    });
  });

  it('serializes custom member list headers and keeps explicitly false values', async () => {
    const { members, fetch, request } = setup();
    const response = { content: [{ id: 1, name: 'Example User' }] };
    fetch.mockResolvedValueOnce(Response.json(response)).mockResolvedValueOnce(Response.json(response));
    await expect(members.getAvailableChapterMembers({
      alphabetical: true, validateMemberStatus: false, includeNonMembers: true, slipType: 'TYFCB',
    })).resolves.toEqual(response);
    await members.getAvailableChapterMembers();

    expect(request(0).url.href).toBe(`${apiBaseUrl}/member-api/slips/available-members-list`);
    expect(request(0).method).toBe('GET');
    const headers = request(0).headers;
    expect(headers.get('alphabetical')).toBe('true');
    expect(headers.get('validate-member-status')).toBe('false');
    expect(headers.get('include-non-members')).toBe('true');
    expect(headers.get('slip-type')).toBe('TYFCB');
    for (const header of ['alphabetical', 'validate-member-status', 'include-non-members', 'slip-type']) {
      expect(request(1).headers.has(header)).toBe(false);
    }
  });

  it('blocks profile writes and the verification-email GET before transport sends them', async () => {
    const { members, fetch } = setup();
    await expect(members.updateBio(bio)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(members.updatePrivacy(privacy)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(members.updateAddress(addressUpdate)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(members.updatePaymentSettings(paymentUpdate)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(members.deleteProfileImage('PROFILE')).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(members.deleteGalleryImage(galleryDelete)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(members.sendVerificationEmail()).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the documented routes, bodies, headers and verbs when writes are enabled', async () => {
    const { members, request } = setup(true);
    await expect(members.updateBio(bio)).resolves.toEqual(success);
    await members.updatePrivacy(privacy);
    await members.updateAddress(addressUpdate);
    await members.updatePaymentSettings(paymentUpdate);
    await members.deleteGalleryImage(galleryDelete);
    const bodyRequests = [
      ['POST', '/member-api/v2/bio', bio],
      ['PUT', '/member-api/v2/privacy-settings', privacy],
      ['PUT', '/member-api//v2/address', addressUpdate],
      ['PUT', '/member-api//v2/payment-settings', paymentUpdate],
      ['DELETE', '/core-api/profile/image-gallery', galleryDelete],
    ] as const;
    bodyRequests.forEach(([method, path, body], index) => {
      expect(request(index).method).toBe(method);
      expect(request(index).url.pathname).toBe(path);
      expect(JSON.parse(String(request(index).body))).toEqual(body);
    });

    await members.deleteProfileImage('COMPANY');
    expect(request().method).toBe('DELETE');
    expect(request().url.pathname).toBe('/core-api/profile/delete-image');
    expect(request().headers.get('image-type')).toBe('COMPANY');
    expect(request().body).toBeUndefined();

    await members.sendVerificationEmail();
    expect(request().method).toBe('GET');
    expect(request().url.pathname).toBe('/member-api/v2/send-verification-email');
  });
});

const referral: ReferralSlipRequest = {
  referralPersonName: 'Example User', cardGiven: true, callRequired: false, confidential: false,
  address: '', phoneNumber: '', emailAddress: '', comments: 'Example introduction',
  toIdUser: 1, referralType: 'OUTSIDE', temperature: 3,
};
const tyfcb: TyfcbSlipRequest = {
  comments: '', fromUser: 1, nonMemberGroup: null, origin: 'CONNECT', referralAmount: 100,
  referralType: 'OUTSIDE', repeatBusinessFlag: false, trackedReferralId: 0,
};
const oneToOne: OneToOneSlipRequest = {
  metWithUserID: 1, initiatedMeeting: true, dateMet: '2026-12-01T10:00:00',
  location: 'Example venue', comments: '', origin: 'CONNECT',
};
const ceu: CeuSlipRequest = {
  advancedBniTrainingModuleAttendance: 0, bniBookByDrIvanMisnerAttendance: 0,
  leadershipTeamTrainingAttendance: 0, memberSuccessProgramAttendance: 0,
  otherBniEndorsedNetworkingWorkshopAttendance: 0, podcastAttendance: 1,
  readSuccessNetAttendance: 0, origin: 'CONNECT',
};

describe('SlipsModule', () => {
  it('gates every slip write', async () => {
    const { slips, fetch } = setup();
    await expect(slips.createReferral(referral)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(slips.createTyfcb(tyfcb)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(slips.createOneToOne(oneToOne, { bypassDuplicateCheck: true })).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(slips.createCeu(ceu)).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses the case-sensitive slip paths and JSON bodies', async () => {
    const { slips, request } = setup(true);
    await slips.createReferral(referral);
    await slips.createTyfcb(tyfcb);
    await slips.createCeu(ceu, viewAs);
    const requests = [
      ['referral', referral], ['TYFCB', tyfcb], ['CEU?uuId=member-example%2Bother&memberId=member-1', ceu],
    ] as const;
    requests.forEach(([path, body], index) => {
      expect(request(index).method).toBe('PUT');
      expect(request(index).url.href).toBe(`${apiBaseUrl}/member-api/slips/${path}`);
      expect(JSON.parse(String(request(index).body))).toEqual(body);
    });
  });

  it('surfaces HTTP 428 and allows an explicit duplicate-check bypass on a later call', async () => {
    const { slips, fetch, request } = setup(true);
    fetch.mockResolvedValueOnce(Response.json({ error: { apiErrors: [] } }, { status: 428 }));

    await expect(slips.createOneToOne(oneToOne)).rejects.toBeInstanceOf(BniDuplicateSlipError);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(request(0).headers.has('bypassCheck')).toBe(false);

    await slips.createOneToOne(oneToOne, { bypassDuplicateCheck: true });
    expect(request(1).url.pathname).toBe('/member-api/slips/one2one');
    expect(request(1).method).toBe('PUT');
    expect(request(1).headers.get('bypassCheck')).toBe('true');
    expect(JSON.parse(String(request(1).body))).toEqual(oneToOne);
  });

  it('posts legacy date validation and tracking forms and preserves the original table cells', async () => {
    const { slips, fetch, request } = setup();
    const optionsHtml = '<a class="modalreferral" href="/example">Edit</a>';
    const trackedReferralDataList = [
      [' <span>Example &amp; Company</span> ', 'user@example.test', null, '12/01/2026', 'Open', 0, optionsHtml],
      ['Example User', '', '', '12/02/2026', 'Closed', '$100.00', ''],
    ];
    fetch.mockResolvedValueOnce(Response.json({ message: 'true' }))
      .mockResolvedValueOnce(Response.json({ message: 'false' }))
      .mockResolvedValueOnce(Response.json({ trackedReferralDataList }))
      .mockResolvedValueOnce(Response.json({ trackedReferralDataList: [] }));
    const dates = { startDate: '12/01/2026', endDate: '12/10/2026' };

    await expect(slips.isValidTrackingDateRange(dates)).resolves.toBe(true);
    await expect(slips.isValidTrackingDateRange(dates)).resolves.toBe(false);
    await expect(slips.listTrackedReferrals({ ...dates, status: 'Open' })).resolves.toEqual({
      trackedReferralDataList,
      rows: [
        { referralName: 'Example & Company', email: 'user@example.test', phone: '', date: '12/01/2026', status: 'Open', tyfcb: '0', optionsHtml },
        { referralName: 'Example User', email: '', phone: '', date: '12/02/2026', status: 'Closed', tyfcb: '$100.00', optionsHtml: '' },
      ],
    });
    await expect(slips.listTrackedReferrals(dates)).resolves.toEqual({ trackedReferralDataList: [], rows: [] });

    expect(request(0).url.href).toBe(`${webBaseUrl}/web/secure/isValidMonthDiff`);
    expect(request(2).url.href).toBe(`${webBaseUrl}/web/secure/referralTrackingSheetJson`);
    expect(request(0).method).toBe('POST');
    expect(request(2).method).toBe('POST');
    expect(request(2).headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(request(2).headers.get('Content-Type')).toMatch(/^application\/x-www-form-urlencoded/);
    expect(Object.fromEntries(new URLSearchParams(String(request(0).body)))).toEqual(dates);
    expect(Object.fromEntries(new URLSearchParams(String(request(2).body)))).toEqual({ ...dates, status: 'Open' });
    expect(new URLSearchParams(String(request(3).body)).get('status')).toBe('');
  });
});

describe('SearchModule', () => {
  it('uses read-only POSTs and puts the optional advanced search IP in a header', async () => {
    const { search, fetch, request } = setup();
    const advanced: AdvancedSearchPayload = { search_keywords: 'Example', concept_id: 1, page_no: 1, per_page: 10 };
    const cross: CrossChapterSearchRequest = {
      company: '', firstName: 'Example', lastName: '', includeMe: false, pageNumber: 1, pageSize: 10,
    };
    const advancedPage = { content: { search_results: [], total_results: 0, total_pages: 0 } };
    const crossPage = { content: { results: [] } };
    fetch.mockResolvedValueOnce(Response.json(advancedPage))
      .mockResolvedValueOnce(Response.json(advancedPage))
      .mockResolvedValueOnce(Response.json(crossPage));

    await expect(search.searchMembersAdvanced(advanced, { clientIp: '192.0.2.1' })).resolves.toEqual(advancedPage);
    await search.searchMembersAdvanced(advanced);
    await expect(search.searchCrossChapter(cross)).resolves.toEqual(crossPage);

    expect(request(0).url.href).toBe(`${apiBaseUrl}/connect-search-api/search/member/advanced`);
    expect(request(0).method).toBe('POST');
    expect(request(0).headers.get('ipaddress')).toBe('192.0.2.1');
    expect(JSON.parse(String(request(0).body))).toEqual(advanced);
    expect(request(1).headers.has('ipaddress')).toBe(false);
    expect(request(2).url.href).toBe(`${apiBaseUrl}/member-api/cross-chapter-search`);
    expect(request(2).method).toBe('POST');
    expect(JSON.parse(String(request(2).body))).toEqual(cross);
  });
});
