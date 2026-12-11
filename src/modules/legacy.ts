import type { LegacyTransport } from '../core/legacy-transport.js';
import {
  legacyActionMenuSchema,
  legacyBuildDetailsSchema,
  legacyCategoryTreeSchema,
  legacyChapterNewsSchema,
  legacyDataTableLanguageSchema,
  legacyEmailVerificationSchema,
  legacyFilterMenuSchema,
  legacyLocaleSchema,
  legacyMessageNavSchema,
  legacyMessageTableSchema,
  legacyNavMenuSchema,
  legacyNotificationsSchema,
  legacyQuickMenuSchema,
  legacyRequestEmailVerificationSchema,
  legacyTranslatorSchema,
  legacyUnreadMessagesSchema,
  legacyUpcomingEventNotificationsSchema,
  legacyUpcomingEventsSchema,
  legacyUserHistorySchema,
  legacyUserInfoSchema,
  legacyVisitorInvitationSchema,
  legacyVisitorRecipientsSchema,
} from '../schemas/legacy.js';

const securePath = '/web/secure';

type LegacyId = string | number;

/** @wire LIVE */
export interface LegacyUserInfo {
  firstName: string;
  lastName: string;
  userId: string;
  userBundle: string;
  currentDate: string;
  emailBlocked: boolean;
  translationUserToken: string;
  uveUserLinkToken: string;
  verifiedUserToken: string;
  checksum: string;
}

/** @wire LIVE */
export interface LegacyLocaleResponse {
  loggedInUserLocale: string;
  loggedInUserShortDatformatForJs: string;
}

/** @wire LIVE */
export interface LegacyDataTableLanguage {
  oPaginate: {
    sFirst: string;
    sLast: string;
    sNext: string;
    sPrevious: string;
  };
  sInfo: string;
  sInfoEmpty: string;
  sInfoFiltered: string;
  sInfoPostFix: string;
  sLengthMenu: string;
  sProcessing: string;
  sSearch: string;
  sUrl: string;
  sZeroRecords: string;
}

/** @wire LIVE */
export interface LegacyMenuNode {
  altLink: string | null;
  cssClass: string;
  displayOrder: number;
  helpLink: string | null;
  hide: boolean;
  link: string;
  name: string | null;
  sub: LegacyMenuNode[];
  tab: boolean;
  text: string;
  tile: string | null;
}

/** @wire LIVE */
export interface LegacyNavMenuResponse {
  menuJsonVO: LegacyMenuNode[];
  message: null;
}

/** @wire LIVE */
export interface LegacyQuickMenuResponse {
  accountNav: {
    button: {
      className: string;
      id: string;
      name: string;
      subNav: unknown[];
      url: string;
    };
  }[];
}

/** @wire LIVE */
export interface LegacyChapterParams {
  countryId: LegacyId;
  regionId: LegacyId;
  chapterId: LegacyId;
}

/** @wire LIVE IDs may be empty strings when a selection is cleared. */
export interface LegacyFilterMenuParams extends LegacyChapterParams {
  orgSubClasses: string;
  url: string;
}

/** @wire LIVE */
interface LegacyFilterNode {
  id: number;
  name: string;
  isDummy: boolean;
}

/** @wire LIVE */
export interface LegacyFilterMenuResponse {
  menuJsonVO: (LegacyFilterNode & {
    idOSC: null;
    subOSC: null;
    sub: (LegacyFilterNode & {
      idOSC: null;
      subOSC: { id: number; name: string; allowed: boolean }[];
      sub: (LegacyFilterNode & {
        idOSC: 1 | 2 | 3;
        sub: null;
        subOSC: null;
      })[];
    })[];
  })[];
}

/** @wire LIVE */
export interface LegacyMessageNavResponse {
  link: string;
  name: string;
  totalunread: number;
  msgsub: {
    descriptionKey: string;
    link: string;
    name: string;
    text: string;
    unread: number;
  }[];
}

/** @wire LIVE HTML fragments in table cells are returned verbatim. */
export interface LegacyMessageTable {
  aaData: [checkbox: string, correspondent: string, subject: string, date: string][];
}

/** @wire STATIC Subject and sender name can contain HTML. */
export interface LegacyUnreadMessage {
  messageId: number;
  messageSubject: string;
  senderId: number;
  senderName: string;
}

/** @wire LIVE HTML fragments in table cells are returned verbatim. */
export interface LegacyUpcomingEventsTable {
  aaData: [eventName: string, startTime: string, location: string][];
}

/** @wire LIVE */
export interface LegacyNotification {
  eventId: number;
  notificationText: string;
  startDateinMillis: number;
}

/** @wire STATIC */
export interface LegacyUpcomingEventNotification {
  eventId?: number;
  notificationText: string;
  [key: string]: unknown;
}

/** @wire LIVE */
export interface LegacyCategoryTreeResponse {
  menuJsonVO: {
    id: number;
    id2: number;
    name: string;
    sub: { encryptMemberId: null; id: number; name: string; selected: null }[];
  }[];
}

/** @wire LIVE */
export interface LegacyChapterNewsResponse {
  message: string | null;
}

/** @wire STATIC */
export interface LegacyVisitorInvitationForm {
  orgId: LegacyId;
  chapterId: LegacyId;
  emailFormSubmit: string;
  visitorTitle: string;
  visitorFName: string;
  visitorLName: string;
  visitorCompanyName: string;
  visitorEmail: string;
  messageBody: string;
}

/** @wire STATIC */
export interface LegacyVisitorInvitationResponse {
  message?: string;
}

/** @wire STATIC */
export interface LegacyVisitorEmailSearchForm {
  emailFormSubmit: string;
  regionId: LegacyId;
  chapterId: LegacyId;
  filterByEnteredAfter: string;
  filterByEnteredBefore: string;
}

/** @wire STATIC */
export interface LegacyVisitorEmailSearchResponse {
  messageRecipients: string;
}

/** @wire LIVE */
export type LegacyEmailSearchType = 'person' | 'user' | 'individual';

/** @wire LIVE */
export interface LegacyEmailVerificationParams {
  searchByType: LegacyEmailSearchType;
  searchByEmail: string;
}

/** @wire LIVE */
export interface LegacyEmailVerificationResponse {
  verified: boolean;
  blocked: boolean;
}

/** @wire STATIC */
export interface LegacyRequestEmailVerificationForm {
  searchByType: LegacyEmailSearchType;
  searchById: LegacyId;
  searchByOrgId?: LegacyId;
  regionId?: LegacyId;
  chapterId?: LegacyId;
}

/** @wire STATIC */
export interface LegacyRequestEmailVerificationResponse {
  message: string;
}

/** @wire STATIC */
export interface LegacyUserHistoryParams {
  userId: LegacyId;
  categoryLevel: 1 | 2;
  showOrigin?: true;
}

/** @wire STATIC */
export interface LegacyUserHistoryResponse {
  aaData: unknown[][];
}

/** @wire LIVE */
export interface LegacyTranslatorResponse {
  message: 'true' | 'false';
}

/** @wire LIVE */
export interface LegacyBuildDetails {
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

export class LegacyModule {
  constructor(private readonly legacy: LegacyTransport) {}

  /** @wire LIVE */
  getUserInfo(): Promise<LegacyUserInfo> {
    return this.legacy.getJson(`${securePath}/userInfo`, { schema: legacyUserInfoSchema });
  }

  /** @wire LIVE */
  getLocale(): Promise<LegacyLocaleResponse> {
    return this.legacy.getJson(`${securePath}/loggedInUserLocale`, { schema: legacyLocaleSchema });
  }

  /** @wire LIVE */
  getDataTableLanguage(): Promise<LegacyDataTableLanguage> {
    return this.legacy.getJson(`${securePath}/localizedDataTableJson`, { schema: legacyDataTableLanguageSchema });
  }

  /** @wire LIVE */
  getNavMenu(): Promise<LegacyNavMenuResponse> {
    return this.legacy.getJson(`${securePath}/navMenu`, { schema: legacyNavMenuSchema });
  }

  /** @wire LIVE */
  getQuickMenu(): Promise<LegacyQuickMenuResponse> {
    return this.legacy.getJson(`${securePath}/quickmenu`, { schema: legacyQuickMenuSchema });
  }

  /** @wire LIVE */
  getFilterMenu(params: LegacyFilterMenuParams): Promise<LegacyFilterMenuResponse> {
    return this.legacy.postFormJson(`${securePath}/filterMenu`, { ...params }, { schema: legacyFilterMenuSchema, isWrite: false });
  }

  /** @wire LIVE */
  getActionMenu(params: LegacyChapterParams): Promise<{ menuJsonVO: LegacyMenuNode[] }> {
    return this.legacy.postFormJson(`${securePath}/operationsActionMenuJson`, { ...params }, { schema: legacyActionMenuSchema, isWrite: false });
  }

  /** @wire LIVE */
  getMessageNav(): Promise<LegacyMessageNavResponse> {
    return this.legacy.getJson(`${securePath}/messagesViewMessageNavJson`, { schema: legacyMessageNavSchema });
  }

  /** @wire LIVE */
  listInboxMessages(): Promise<LegacyMessageTable> {
    return this.legacy.getJson(`${securePath}/messagesViewInboxJson`, { schema: legacyMessageTableSchema });
  }

  /** @wire LIVE */
  listSentMessages(): Promise<LegacyMessageTable> {
    return this.legacy.getJson(`${securePath}/messagesViewSentMessageJson`, { schema: legacyMessageTableSchema });
  }

  /** @wire STATIC */
  listUnreadMessages(): Promise<LegacyUnreadMessage[]> {
    return this.legacy.getJson(`${securePath}/viewAccordionUnreadMessagesListJson`, { schema: legacyUnreadMessagesSchema });
  }

  /** @wire STATIC */
  readMessage(messageId: LegacyId): Promise<string> {
    // Opening an inbox message can mark it as read.
    return this.legacy.getHtml(`${securePath}/readMessage`, { query: { messageId }, isWrite: true });
  }

  /** @wire STATIC Multiple selected checkboxes submit repeated msgId fields. */
  deleteInboxMessages(messageIds: readonly LegacyId[]): Promise<string> {
    return this.legacy.postFormHtml(`${securePath}/deleteInboxMessage`, { msgId: messageIds }, { isWrite: true });
  }

  /** @wire STATIC Multiple selected checkboxes submit repeated msgId fields. */
  deleteSentMessages(messageIds: readonly LegacyId[]): Promise<string> {
    return this.legacy.postFormHtml(`${securePath}/deleteSentMessage`, { msgId: messageIds }, { isWrite: true });
  }

  /** @wire LIVE */
  listUpcomingEvents(): Promise<LegacyUpcomingEventsTable> {
    return this.legacy.getJson(`${securePath}/viewUpcomingEventsJson`, { schema: legacyUpcomingEventsSchema });
  }

  /** @wire STATIC */
  listUpcomingEventNotifications(eventLimit = 31): Promise<LegacyUpcomingEventNotification[]> {
    return this.legacy.getJson(`${securePath}/accordionViewUpcomingEventsNotifications`, { schema: legacyUpcomingEventNotificationsSchema, query: { eventLimit } });
  }

  /** @wire LIVE */
  getNotifications(): Promise<LegacyNotification[]> {
    return this.legacy.getJson(`${securePath}/accordionViewNotifications`, { schema: legacyNotificationsSchema });
  }

  /** @wire LIVE */
  getCategoryTree(regionId: LegacyId): Promise<LegacyCategoryTreeResponse> {
    return this.legacy.getJson(`${securePath}/operationsHQCategoryTreeJsonVOJson`, { schema: legacyCategoryTreeSchema, query: { regionId } });
  }

  /** @wire LIVE */
  getChapterNews(): Promise<LegacyChapterNewsResponse> {
    return this.legacy.getJson(`${securePath}/operationsChapterManageNews`, { schema: legacyChapterNewsSchema, ajax: false });
  }

  /** @wire STATIC */
  listVisitorEmailRecipients(form: LegacyVisitorEmailSearchForm): Promise<LegacyVisitorEmailSearchResponse> {
    return this.legacy.postFormJson(`${securePath}/operationsChapterEmailVisitorsJson`, { ...form }, { schema: legacyVisitorRecipientsSchema, isWrite: false });
  }

  /** @wire STATIC */
  sendVisitorInvitation(form: LegacyVisitorInvitationForm): Promise<LegacyVisitorInvitationResponse> {
    return this.legacy.postFormJson(`${securePath}/operationsChapterEmailVisitorInvitation`, { ...form }, { schema: legacyVisitorInvitationSchema, isWrite: true });
  }

  /** @wire STATIC Submits the legacy chapter email form. */
  emailMyChapter(params: LegacyChapterParams, messageRecipientList: string): Promise<string> {
    return this.legacy.postFormHtml(`${securePath}/operationsChapterEmailMyChapter`, { messageRecipientList }, {
      query: { ...params }, isWrite: true,
    });
  }

  /** @wire LIVE */
  checkEmailVerification(params: LegacyEmailVerificationParams): Promise<LegacyEmailVerificationResponse> {
    return this.legacy.getJson(`${securePath}/emailVerificationCheck`, { schema: legacyEmailVerificationSchema, query: { ...params } });
  }

  /** @wire STATIC */
  requestEmailVerification(form: LegacyRequestEmailVerificationForm): Promise<LegacyRequestEmailVerificationResponse> {
    return this.legacy.postFormJson(`${securePath}/requestEmailVerification`, { ...form }, { schema: legacyRequestEmailVerificationSchema, isWrite: true });
  }

  /** @wire STATIC */
  getUserHistory(params: LegacyUserHistoryParams): Promise<LegacyUserHistoryResponse> {
    return this.legacy.getJson(`${securePath}/viewUserHistoryJson`, { schema: legacyUserHistorySchema, query: { ...params, showOrigin: true } });
  }

  /** @wire STATIC */
  getUserHistoryDetail(idUserHistory: LegacyId): Promise<LegacyUserHistoryResponse> {
    return this.legacy.getJson(`${securePath}/viewUserHistoryDetailJson`, { schema: legacyUserHistorySchema, query: { idUserHistory } });
  }

  /** @wire LIVE */
  checkTranslator(): Promise<LegacyTranslatorResponse> {
    return this.legacy.getJson(`${securePath}/checkTranslator`, { schema: legacyTranslatorSchema });
  }

  /** @wire LIVE */
  getBuildDetails(): Promise<LegacyBuildDetails> {
    return this.legacy.getJson(`${securePath}/buildDetails`, { schema: legacyBuildDetailsSchema, ajax: false });
  }

  /** @wire STATIC */
  keepalive(): Promise<void> {
    return this.legacy.keepalive();
  }
}
