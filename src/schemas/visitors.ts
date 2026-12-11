import { z } from 'zod';
import { nullableString } from '../core/validation.js';
import { languageContentSchema } from './dashboard.js';
import { apiEnvelope } from './members.js';

const orgOption = z.looseObject({
  id: z.number(),
  name: z.string(),
  type: z.string().optional(),
  allowed_actions: z.array(z.string()).optional(),
});

export const visitorCountriesSchema = apiEnvelope(z.looseObject({ countries: z.array(orgOption) }));
export const visitorRegionsSchema = apiEnvelope(z.looseObject({ regions: z.array(orgOption) }));
export const visitorChaptersSchema = apiEnvelope(z.looseObject({ chapters: z.array(orgOption) }));

const portalAddress = z.looseObject({
  addressLine1: z.string(),
  addressLine2: z.string(),
  city: z.string(),
  county: z.string(),
  countryId: z.string(),
  postcode: z.string(),
  state: z.string(),
});

export const visitorPortalProfileSchema = apiEnvelope(z.looseObject({
  restricted: z.boolean(),
  id: z.number(),
  uuid: z.string(),
  username: z.string(),
  profile: z.looseObject({
    gdprOptIn: z.boolean(),
    details: z.looseObject({
      titleId: z.number().nullable(),
      firstName: z.string(),
      lastName: z.string(),
      companyName: z.string(),
      suffix: z.string(),
      gender: nullableString,
      taxReference: nullableString,
      registeredTaxOffice: nullableString,
      languageId: z.number(),
    }),
    contact: z.looseObject({
      emailAddress: z.string(),
      phoneNumber: z.string(),
      directNumber: nullableString,
      homeNumber: nullableString,
      mobileNumber: nullableString,
      pagerNumber: nullableString,
      voicemailNumber: nullableString,
      tollfreeNumber: nullableString,
      faxNumber: z.string(),
      websiteUrl: z.string(),
    }),
    address: z.looseObject({ main: portalAddress, billing: portalAddress }),
  }),
  socialNetworks: z.array(z.looseObject({ id: z.number(), url: z.string() })),
  history: z.unknown(),
}));

const visitorLanguage = languageContentSchema.extend({ languageOrientation: nullableString });
export const visitorLanguageSchema = apiEnvelope(visitorLanguage);
export const visitorChapterDetailSchema = apiEnvelope(z.looseObject({
  id: z.number(),
  name: z.string(),
  phoneNumber: z.string(),
  meetingDay: z.string(),
  meetingTime: z.string(),
  locationName: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string(),
  city: z.string(),
  state: z.string(),
  postalCode: z.string(),
  country: z.string(),
  countryId: z.number(),
  region: z.number(),
  regionName: z.string(),
  countryName: z.string(),
  directions: z.string(),
  totalMemberCount: z.number(),
  chapterUrl: z.string(),
  visitChapterUrl: z.string(),
  chapterText: z.string(),
  categoryVersion: z.number(),
  onlineApplicationsEnabled: z.boolean(),
  timezone: z.looseObject({ id: z.number(), zoneId: z.string(), offset: z.string() }),
  streamlineRenewalsEnabled: z.boolean(),
  language: visitorLanguage,
  defaultLanguage: visitorLanguage,
  onlineMeetingLink: z.string(),
  meetingType: z.string(),
  chapterType: z.string(),
  crossChapterSearch: z.boolean(),
  meetingTypeText: z.string(),
  meetingTypeToken: z.string(),
  meetingDuration: z.number(),
}));

const country = z.looseObject({ id: z.number(), name: z.string() });
const region = country.extend({ parent_id: z.number() });
const chapter = region.extend({ allowed_actions: z.array(z.string()) });
export const visitorMenuAccessSchema = apiEnvelope(z.looseObject({
  countries: z.array(country),
  regions: z.array(region),
  chapters: z.array(chapter),
}));

export const visitorDisallowedDatesSchema = apiEnvelope(z.looseObject({ disallowedDates: z.array(z.unknown()) }));

export const visitorMarkingStatusSchema = apiEnvelope(z.array(z.looseObject({
  id: z.union([z.number(), z.string()]),
  markingAttendedStatus: z.enum(['COMPLETE', 'PENDING', 'TIMEOUT']).nullish(),
})));

// The captured visitor bundle passes these endpoints' content through opaquely.
export const visitorOpaqueContentSchema = apiEnvelope(z.nonoptional(z.unknown()));
