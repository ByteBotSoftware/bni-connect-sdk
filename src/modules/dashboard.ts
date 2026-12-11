import type { ApiTransport } from '../core/api-transport.js';
import type { LegacyTransport } from '../core/legacy-transport.js';
import type { ApiEnvelope, CoreProfileContent, MessageInfoContent, ProfileCompleteContent, ViewAsMember } from './members.js';
import type { SlipType } from './slips.js';
import { coreProfileSchema, messageInfoSchema, profileCompleteSchema } from '../schemas/members.js';
import {
  chatbotInfoSchema,
  crossChapterEnabledSchema,
  dashboardFlagsSchema,
  dashboardLanguageSchema,
  dashboardNavSchema,
  dashboardPermissionsSchema,
  dashboardStatsSchema,
  graphStatsSchema,
  renewalEligibilitySchema,
  shortcutMenuSchema,
  translationsSchema,
  upcomingMeetingsSchema,
} from '../schemas/dashboard.js';
import { legacyBuildDetailsSchema, legacyFilterMenuSchema, legacyQuickMenuSchema } from '../schemas/legacy.js';

const dashboard = '/member-api/v2/dashboard';

/** @wire STATIC */
export type DashboardTimeframe = 'SIX_MONTHS' | 'TWELVE_MONTHS' | 'LIFETIME';

/** @wire LIVE */
export interface RenewalEligibilityContent {
  memberId: number | null;
  renewalDueDate: string | null;
  mspStatus: boolean;
  countryId: number | null;
  regionId: number | null;
  chapterId: number | null;
  chapterName: string | null;
  encryptedIdMembership?: string | null;
  encryptedIdOrg?: string | null;
  renewNowEnabled: boolean;
  membershipStatus: string | null;
  clientIp: string | null;
  member: boolean;
  searchV2Enabled: boolean;
}

/** @wire LIVE */
export interface DashboardStatsContent {
  tyfcbReceived: string;
  tyfcbGiven: string;
  referralsReceived: string;
  referralsGiven: string;
  visitors: string;
  oneToOnes: string;
  chapterEducationalUnits: string;
  currencySymbol: string;
}

/** @wire LIVE */
export interface DashboardFlagsContent {
  userId: number;
  showTYFCB: boolean;
  showOne2One: boolean;
  showReferral: boolean;
  showCEU: boolean;
}

/** @wire LIVE */
export interface GraphPoint {
  year: number;
  month: number;
  monthName: string;
  value: number;
}

/** @wire LIVE */
export interface GraphStatsContent {
  userId: number;
  tyfcbGiven: GraphPoint[];
  tyfcbReceived: GraphPoint[];
  referralsGiven: GraphPoint[];
  referralsReceived: GraphPoint[];
  oneToOnes: GraphPoint[];
  visitors: GraphPoint[];
  ceu: GraphPoint[];
  scale: string;
}

/** @wire LIVE */
export interface CheckPermissionContent {
  permissionMap: Partial<Record<string, boolean>>;
}

/** @wire LIVE */
export interface DashboardNavNode {
  id: number;
  text: string;
  link: string;
  displayOrder: number;
  hide: boolean;
  tab: boolean;
  tile: string | null;
  sub: DashboardNavNode[];
}

/** @wire LIVE */
export interface ChatbotInfoContent {
  chatbotUrl: string;
  personalAiAvailable: boolean;
}

/** @wire LIVE */
export interface UpcomingMeeting {
  id: number | null;
  name: string;
  meetingFromDate: string | null;
  meetingToDate: string | null;
  meetingType: string | null;
  location: string | null;
  city: string | null;
  link: string;
  meetingDate: string;
  category: string;
  translatedMeetingDate: string;
  meetingTime: string | null;
  meetingTypeDescription: string | null;
  translatedMeetingTime: string | null;
}

/** @wire LIVE */
export interface UpcomingMeetingsContent {
  meetings: UpcomingMeeting[];
  upcomingEventsRedirect: string;
}

/** @wire STATIC */
export interface ShortcutMenuRequest {
  countryId: number | null;
  regionId: number | null;
  chapterId: number | null;
}

/** @wire LIVE */
export interface ShortcutMenuItem {
  id: number;
  text: string;
  toolTip: string | null;
  type: string;
  url: string;
  pageTitle: string | null;
  displayOrder: number;
  selected: boolean;
  helpLink: string | null;
  sub: unknown[];
}

/** @wire LIVE */
export interface ShortcutMenuContent {
  shortcutsMenus: ShortcutMenuItem[];
}

/** @wire STATIC */
export interface CrossChapterEnabledContent {
  crossChapterEnabled: boolean;
}

/** @wire LIVE */
export interface DashboardQuickMenuButton {
  className: string;
  id: string;
  name: string;
  subNav: unknown[];
  url: string;
}

/** @wire LIVE */
export interface DashboardQuickMenuResponse {
  accountNav: { button: DashboardQuickMenuButton }[];
}

/** @wire LIVE */
export interface DashboardBuildDetails {
  browserPolicyToken: string;
  browserPolicyUrl: string;
  buildDate: string;
  buildVersion: string;
  copyrightToken: string;
  helpUrl: string;
  helpUrlToken: string;
  privacyText: string;
  privacyToken: string;
  releaseVersion: string;
  tou: string;
  touToken: string;
}

/** @wire LIVE Observed in the legacy filter-menu response. */
export interface DashboardFilterOrgType {
  id: number;
  name: string;
  allowed: boolean;
}

/** @wire LIVE Observed in the legacy filter-menu response. */
export interface DashboardFilterNode<OrgType, Children, OrgTypes> {
  id: number;
  name: string;
  isDummy: boolean;
  idOSC: OrgType;
  sub: Children;
  subOSC: OrgTypes;
}

/** @wire LIVE */
export type DashboardFilterChapter = DashboardFilterNode<1 | 2 | 3, null, null>;

/** @wire LIVE */
export type DashboardFilterRegion = DashboardFilterNode<null, DashboardFilterChapter[], DashboardFilterOrgType[]>;

/** @wire LIVE */
export type DashboardFilterCountry = DashboardFilterNode<null, DashboardFilterRegion[], null>;

/** @wire LIVE Observed on legacy pages using the same endpoint. */
export interface DashboardFilterMenuResponse {
  menuJsonVO: DashboardFilterCountry[];
}

/** @wire LIVE */
export interface DashboardLanguageContent {
  languageId: number;
  localeCode: string;
  descriptionKey: string;
  languageOrientation: string;
}

/** @wire LIVE */
export interface DashboardTranslationsContent {
  translations: Record<string, string>;
}

export class DashboardModule {
  constructor(private readonly api: ApiTransport, private readonly legacy: LegacyTransport) {}

  /** @wire LIVE */
  getCoreProfile(): Promise<ApiEnvelope<CoreProfileContent>> {
    return this.api.get('/core-api/profile', { schema: coreProfileSchema });
  }

  /** @wire LIVE */
  getRenewalEligibility(locale = ''): Promise<ApiEnvelope<RenewalEligibilityContent>> {
    return this.api.get(`${dashboard}/renewal-eligibility`, { schema: renewalEligibilitySchema, query: { locale } });
  }

  /** @wire LIVE */
  getStats(timeframe: DashboardTimeframe): Promise<ApiEnvelope<DashboardStatsContent>> {
    return this.api.get(`${dashboard}/stats`, { schema: dashboardStatsSchema, headers: { timeframe_range: timeframe } });
  }

  /** @wire LIVE */
  getGraphStats(timeframe: DashboardTimeframe): Promise<ApiEnvelope<GraphStatsContent>> {
    return this.api.get(`${dashboard}/graph-stats`, { schema: graphStatsSchema, query: { timeframe_range: timeframe } });
  }

  /** @wire LIVE */
  getFlags(): Promise<ApiEnvelope<DashboardFlagsContent>> {
    return this.api.get(`${dashboard}/dashboard-flags`, { schema: dashboardFlagsSchema });
  }

  /** @wire LIVE */
  checkPermissions(permissions: readonly string[]): Promise<ApiEnvelope<CheckPermissionContent>> {
    return this.api.get('/member-api/v2/check-permission', { schema: dashboardPermissionsSchema, query: { permissions: permissions.join(',') } });
  }

  /** @wire LIVE */
  getNavMenu(): Promise<ApiEnvelope<DashboardNavNode>> {
    return this.api.get('/member-api/v2/nav-menu', { schema: dashboardNavSchema });
  }

  /** @wire LIVE */
  getMessageInfo(): Promise<ApiEnvelope<MessageInfoContent>> {
    return this.api.get('/member-api/v2/message-info', { schema: messageInfoSchema });
  }

  /** @wire LIVE */
  getChatbotInfo(): Promise<ApiEnvelope<ChatbotInfoContent>> {
    return this.api.get(`${dashboard}/chatbot-info`, { schema: chatbotInfoSchema });
  }

  /** @wire LIVE */
  getProfileComplete(viewAs?: ViewAsMember): Promise<ApiEnvelope<ProfileCompleteContent>> {
    return this.api.get('/member-api/v2/profile-complete', { schema: profileCompleteSchema, query: { uuId: viewAs?.uuId, memberId: viewAs?.memberId } });
  }

  /** @wire LIVE */
  getUpcomingMeetings(locale = 'en_US'): Promise<ApiEnvelope<UpcomingMeetingsContent>> {
    return this.api.get(`${dashboard}/upcoming-meetings`, { schema: upcomingMeetingsSchema, query: { locale } });
  }

  /** @wire LIVE */
  getShortcutMenu(payload: ShortcutMenuRequest): Promise<ApiEnvelope<ShortcutMenuContent>> {
    return this.api.post(`${dashboard}/shortcut-menu`, { schema: shortcutMenuSchema, body: payload, isWrite: false });
  }

  /** @wire STATIC */
  getCrossChapterEnabled(slipType: SlipType): Promise<ApiEnvelope<CrossChapterEnabledContent>> {
    return this.api.get(`${dashboard}/cross-chapter-enabled`, { schema: crossChapterEnabledSchema, headers: { 'slip-type': slipType } });
  }

  /** @wire LIVE */
  getLanguage(locale = 'en_US'): Promise<ApiEnvelope<DashboardLanguageContent>> {
    return this.api.get(`/core-api/public/languages/${encodeURIComponent(locale)}`, { schema: dashboardLanguageSchema });
  }

  /** @wire LIVE */
  getTranslations(locale = 'en_US'): Promise<ApiEnvelope<DashboardTranslationsContent>> {
    return this.api.get('/social-api/translations/member-dashboard', { schema: translationsSchema, query: { locale } });
  }

  /** @wire LIVE */
  getQuickMenu(): Promise<DashboardQuickMenuResponse> {
    return this.legacy.getJson('/web/secure/quickmenu', {
      schema: legacyQuickMenuSchema,
      ajax: false,
      headers: { 'ACA-Origin': '*', 'Content-Type': 'application/json' },
    });
  }

  /** @wire LIVE */
  async getBuildDetails(): Promise<DashboardBuildDetails> {
    const token = await this.api.auth.getValidAccessToken();
    return this.legacy.getJson('/web/secure/buildDetails', {
      schema: legacyBuildDetailsSchema,
      ajax: false,
      headers: {
        Authorization: `Bearer ${token}`,
        'ACA-Origin': '*',
        'ACA-Methods': 'GET',
        'ACA-Headers': 'Content-Type',
      },
    });
  }

  /** @wire STATIC Dashboard home form fields and Bearer header. */
  async getFilterMenu(): Promise<DashboardFilterMenuResponse> {
    const token = await this.api.auth.getValidAccessToken();
    return this.legacy.postFormJson('/web/secure/filterMenu', {
      orgSubClasses: '1,2,3',
      countryId: '',
      regionId: '',
      chapterId: '',
      url: '/web/secure/home',
    }, {
      schema: legacyFilterMenuSchema,
      ajax: false,
      headers: { Authorization: `Bearer ${token}` },
      isWrite: false,
    });
  }
}
