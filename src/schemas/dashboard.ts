import { z } from 'zod';
import { nullableString } from '../core/validation.js';
import type { DashboardNavNode } from '../modules/dashboard.js';
import { apiEnvelope } from './members.js';

export const renewalEligibilitySchema = apiEnvelope(z.looseObject({
  memberId: z.number().nullable(),
  renewalDueDate: nullableString,
  mspStatus: z.boolean(),
  countryId: z.number().nullable(),
  regionId: z.number().nullable(),
  chapterId: z.number().nullable(),
  chapterName: nullableString,
  encryptedIdMembership: nullableString.optional(),
  encryptedIdOrg: nullableString.optional(),
  renewNowEnabled: z.boolean(),
  membershipStatus: nullableString,
  clientIp: nullableString,
  member: z.boolean(),
  searchV2Enabled: z.boolean(),
}));

export const dashboardStatsSchema = apiEnvelope(z.looseObject({
  tyfcbReceived: z.string(),
  tyfcbGiven: z.string(),
  referralsReceived: z.string(),
  referralsGiven: z.string(),
  visitors: z.string(),
  oneToOnes: z.string(),
  chapterEducationalUnits: z.string(),
  currencySymbol: z.string(),
}));

export const dashboardFlagsSchema = apiEnvelope(z.looseObject({
  userId: z.number(),
  showTYFCB: z.boolean(),
  showOne2One: z.boolean(),
  showReferral: z.boolean(),
  showCEU: z.boolean(),
}));

const graphSeries = z.array(z.looseObject({
  year: z.number(),
  month: z.number().optional(),
  monthName: z.string().optional(),
  value: z.number(),
}));
export const graphStatsSchema = apiEnvelope(z.looseObject({
  userId: z.number(),
  tyfcbGiven: graphSeries,
  tyfcbReceived: graphSeries,
  referralsGiven: graphSeries,
  referralsReceived: graphSeries,
  oneToOnes: graphSeries,
  visitors: graphSeries,
  ceu: graphSeries,
  scale: z.string(),
}));

export const dashboardPermissionsSchema = apiEnvelope(z.looseObject({
  permissionMap: z.record(z.string(), z.boolean()),
}));

const dashboardNavNode = z.looseObject({
  id: z.number(),
  text: z.string(),
  link: z.string(),
  displayOrder: z.number(),
  hide: z.boolean(),
  tab: z.boolean(),
  tile: nullableString,
  get sub(): z.ZodArray<z.ZodType<DashboardNavNode>> {
    return z.array(dashboardNavNode);
  },
});
export const dashboardNavSchema = apiEnvelope(dashboardNavNode);

export const chatbotInfoSchema = apiEnvelope(z.looseObject({
  chatbotUrl: z.string(),
  personalAiAvailable: z.boolean(),
}));

export const upcomingMeetingsSchema = apiEnvelope(z.looseObject({
  meetings: z.array(z.looseObject({
    id: z.number().nullable(),
    name: z.string(),
    meetingFromDate: nullableString,
    meetingToDate: nullableString,
    meetingType: nullableString,
    location: nullableString,
    city: nullableString,
    link: z.string(),
    meetingDate: z.string(),
    category: z.string(),
    translatedMeetingDate: z.string(),
    meetingTime: nullableString,
    meetingTypeDescription: nullableString,
    translatedMeetingTime: nullableString,
  })),
  upcomingEventsRedirect: z.string(),
}));

export const shortcutMenuSchema = apiEnvelope(z.looseObject({
  shortcutsMenus: z.array(z.looseObject({
    id: z.number(),
    text: z.string(),
    toolTip: nullableString,
    type: z.string(),
    url: z.string(),
    pageTitle: nullableString,
    displayOrder: z.number(),
    selected: z.boolean(),
    helpLink: nullableString,
    sub: z.array(z.unknown()),
  })),
}));

export const crossChapterEnabledSchema = apiEnvelope(z.looseObject({ crossChapterEnabled: z.boolean() }));

export const languageContentSchema = z.looseObject({
  languageId: z.number(),
  localeCode: z.string(),
  descriptionKey: z.string(),
  languageOrientation: z.string(),
});
export const dashboardLanguageSchema = apiEnvelope(languageContentSchema);

export const translationsSchema = apiEnvelope(z.looseObject({
  translations: z.record(z.string(), z.string()),
}));
