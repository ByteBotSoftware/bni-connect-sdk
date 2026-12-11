import { z } from 'zod';
import { nullableString } from '../core/validation.js';
import type { LegacyMenuNode } from '../modules/legacy.js';

export const legacyUserInfoSchema = z.looseObject({
  firstName: z.string(),
  lastName: z.string(),
  userId: z.string(),
  userBundle: z.string(),
  currentDate: z.string(),
  emailBlocked: z.boolean(),
  translationUserToken: z.string(),
  uveUserLinkToken: z.string(),
  verifiedUserToken: z.string(),
  checksum: z.string(),
});

export const legacyLocaleSchema = z.looseObject({
  loggedInUserLocale: z.string(),
  loggedInUserShortDatformatForJs: z.string(),
});

export const legacyDataTableLanguageSchema = z.looseObject({
  oPaginate: z.looseObject({
    sFirst: z.string(),
    sLast: z.string(),
    sNext: z.string(),
    sPrevious: z.string(),
  }),
  sInfo: z.string(),
  sInfoEmpty: z.string(),
  sInfoFiltered: z.string(),
  sInfoPostFix: z.string(),
  sLengthMenu: z.string(),
  sProcessing: z.string(),
  sSearch: z.string(),
  sUrl: z.string(),
  sZeroRecords: z.string(),
});

const legacyMenuNode = z.looseObject({
  altLink: nullableString,
  cssClass: z.string(),
  displayOrder: z.number(),
  helpLink: nullableString,
  hide: z.boolean(),
  link: z.string(),
  name: nullableString,
  get sub(): z.ZodArray<z.ZodType<LegacyMenuNode>> {
    return z.array(legacyMenuNode);
  },
  tab: z.boolean(),
  text: z.string(),
  tile: nullableString,
});
export const legacyActionMenuSchema = z.looseObject({ menuJsonVO: z.array(legacyMenuNode) });
export const legacyNavMenuSchema = legacyActionMenuSchema.extend({ message: z.null() });

export const legacyQuickMenuSchema = z.looseObject({
  accountNav: z.array(z.looseObject({
    button: z.looseObject({
      className: z.string(),
      id: z.string(),
      name: z.string(),
      subNav: z.array(z.unknown()),
      url: z.string(),
    }),
  })),
});

const orgType = z.looseObject({ id: z.number(), name: z.string(), allowed: z.boolean() });
const filterNode = z.looseObject({ id: z.number(), name: z.string(), isDummy: z.boolean() });
const filterChapter = filterNode.extend({ idOSC: z.literal([1, 2, 3]), sub: z.null(), subOSC: z.null() });
const filterRegion = filterNode.extend({
  idOSC: z.null(),
  sub: z.array(filterChapter),
  subOSC: z.array(orgType),
});
const filterCountry = filterNode.extend({ idOSC: z.null(), sub: z.array(filterRegion), subOSC: z.null() });
export const legacyFilterMenuSchema = z.looseObject({ menuJsonVO: z.array(filterCountry) });

export const legacyMessageNavSchema = z.looseObject({
  link: z.string(),
  name: z.string(),
  totalunread: z.number(),
  msgsub: z.array(z.looseObject({
    descriptionKey: z.string(),
    link: z.string(),
    name: z.string(),
    text: z.string(),
    unread: z.number(),
  })),
});

export const legacyMessageTableSchema = z.looseObject({
  aaData: z.array(z.tuple([z.string(), z.string(), z.string(), z.string()])),
});

export const legacyUnreadMessagesSchema = z.array(z.looseObject({
  messageId: z.number(),
  messageSubject: z.string(),
  senderId: z.number(),
  senderName: z.string(),
}));

export const legacyUpcomingEventsSchema = z.looseObject({
  aaData: z.array(z.tuple([z.string(), z.string(), z.string()])),
});

export const legacyNotificationsSchema = z.array(z.looseObject({
  eventId: z.number(),
  notificationText: z.string(),
  startDateinMillis: z.number(),
}));

export const legacyUpcomingEventNotificationsSchema = z.array(z.looseObject({
  notificationText: z.string(),
  eventId: z.number().optional(),
}));

export const legacyCategoryTreeSchema = z.looseObject({
  menuJsonVO: z.array(z.looseObject({
    id: z.number(),
    id2: z.number(),
    name: z.string(),
    sub: z.array(z.looseObject({
      encryptMemberId: z.null(),
      id: z.number(),
      name: z.string(),
      selected: z.null(),
    })),
  })),
});

export const legacyChapterNewsSchema = z.looseObject({ message: nullableString });
export const legacyVisitorRecipientsSchema = z.looseObject({ messageRecipients: z.string() });
export const legacyVisitorInvitationSchema = z.looseObject({ message: z.string().optional() });
export const legacyEmailVerificationSchema = z.looseObject({ verified: z.boolean(), blocked: z.boolean() });
export const legacyRequestEmailVerificationSchema = z.looseObject({ message: z.string() });
export const legacyUserHistorySchema = z.looseObject({ aaData: z.array(z.array(z.unknown())) });
export const legacyTranslatorSchema = z.looseObject({ message: z.enum(['true', 'false']) });

export const legacyBuildDetailsSchema = z.looseObject({
  browserPolicyToken: z.string(),
  browserPolicyUrl: z.string(),
  buildDate: z.string(),
  buildVersion: z.string(),
  copyrightToken: z.string(),
  helpUrl: z.string(),
  helpUrlToken: z.string(),
  privacyText: z.string(),
  privacyToken: z.string(),
  releaseVersion: z.string(),
  tou: z.string(),
  touToken: z.string(),
});
