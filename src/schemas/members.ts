import { z } from 'zod';
import { nullableString } from '../core/validation.js';

export function apiEnvelope<T extends z.ZodType>(content: T) {
  return z.looseObject({ content });
}

const memberLookup = z.looseObject({ id: z.number(), token: z.string() });
const address = z.looseObject({
  addressLine1: z.string(),
  addressLine2: z.string(),
  city: z.string(),
  state: z.string(),
  country: z.string(),
  postcode: z.string(),
});

const profileString = z.looseObject({ value: z.string() });
const profileNullableString = z.looseObject({ value: nullableString });
export const coreProfileSchema = apiEnvelope(z.looseObject({
  address: z.looseObject({
    addressLine1: profileString,
    addressLine2: profileString,
    city: profileString,
    state: profileString,
    country: profileString,
    postcode: profileString,
  }),
  business: z.looseObject({
    primaryCategory: z.looseObject({ value: memberLookup }),
    secondaryCategory: profileString,
    secondaryCategoryId: z.number(),
    categoriesVersion: z.number(),
    myBusiness: profileString,
    keywords: profileString,
    companyLogoId: profileString,
    companyName: profileString,
    workingOn: profileNullableString,
    translatedPrimaryCategory: profileString,
  }),
  contact: z.looseObject({
    title: profileNullableString,
    firstName: profileString,
    lastName: profileString,
    phoneNumber: profileString,
    mobileNumber: profileNullableString,
    homeNumber: profileNullableString,
    directNumber: profileNullableString,
    pagerNumber: profileNullableString,
    voicemailNumber: profileNullableString,
    tollfreeNumber: profileNullableString,
    faxNumber: profileString,
    emailAddress: profileString,
    websiteUrl: profileString,
    displayName: profileString,
    profileImageId: profileString,
    cmsProfileUrl: profileString,
  }),
  memberInfo: z.looseObject({
    chapter: profileString,
    dueDate: profileString,
    username: profileString,
    memberId: z.number(),
  }),
  websiteDomain: z.string(),
  gdprOptIn: z.boolean(),
  socialBiography: z.looseObject({
    cityOfResidence: z.string(),
    desire: z.string(),
    hobbiesInterests: z.string(),
    keyToSuccess: z.string(),
    mySecret: z.string(),
    pets: z.string(),
    previousJobTypes: z.string(),
    yearsInBusiness: z.number(),
    yearsOfResidence: z.number(),
  }),
  userLocale: z.looseObject({
    userId: z.number(),
    languageId: z.number(),
    locale: z.string(),
    orientation: z.string(),
    timezone: z.string(),
  }),
  shareRevenueData: z.string(),
}));

export const memberHomeSchema = apiEnvelope(z.looseObject({
  userId: z.number().nullable(),
  title: nullableString,
  displayName: z.string(),
  profileImageId: z.string(),
  roleInfo: z.string(),
  phoneNumber: z.string(),
  home: nullableString,
  directNumber: nullableString,
  pagerNumber: nullableString,
  voicemailNumber: nullableString,
  tollfreeNumber: nullableString,
  faxNumber: z.string(),
  emailAddress: z.string(),
  websiteUrl: z.string(),
  networkLinks: z.looseObject({}),
  primaryCategory: z.string(),
  secondaryCategory: z.string(),
  requiredSpeciality: z.string(),
  companyName: z.string(),
  mobileNumber: nullableString,
  business: z.string(),
  keywords: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  suffix: nullableString,
  userName: nullableString,
  language: z.unknown(),
  timezone: z.unknown(),
  address: address.extend({ countryName: z.string() }),
  billingAddress: address.nullable(),
  displayAddressOnPublicProfile: z.boolean().nullable(),
  quickCopyAddress: z.unknown(),
  emailVerificationText: nullableString,
  networkOptions: z.unknown(),
  memberChapter: z.string(),
  memberChapterId: z.number(),
  mspStatus: z.boolean(),
  titles: z.unknown(),
  selectedTitle: z.unknown(),
  ownProfile: z.boolean(),
  memberId: z.number().nullable(),
  accountBlockedMessage: nullableString,
  accountBlocked: z.boolean(),
  canEditName: z.boolean(),
  emailVerified: z.boolean(),
  emailBlocked: z.boolean(),
}));

export const profileCompleteSchema = apiEnvelope(z.looseObject({
  uuid: z.string(),
  personalDetailsScore: z.number(),
  personalDetailsMissing: z.array(z.string()),
  professionalDetailsScore: z.number(),
  professionalDetailsMissing: z.array(z.string()),
  myBioScore: z.number(),
  myBioMissing: z.array(z.string()),
}));

export const messageInfoSchema = apiEnvelope(z.looseObject({ inboxMessageCount: z.number() }));
export const membershipDurationSchema = apiEnvelope(z.looseObject({ membershipDuration: z.string() }));
export const memberTrainingsSchema = apiEnvelope(z.looseObject({
  membershipTrainingDetailResponse: z.array(z.looseObject({
    idMembershipTraining: z.number(),
    idEventType: z.number(),
    eventType: z.string(),
    attendedOn: z.string(),
    eventName: z.string(),
    trainingYear: z.number(),
  })),
}));

// The capture had no items. These fields are inferred from the gallery UI.
const galleryImage = z.looseObject({
  title: z.string(),
  description: z.string(),
  thumbnailImageObjectId: z.string(),
  originalImageObjectId: z.string(),
  picId: z.string(),
});
export const memberImageGallerySchema = apiEnvelope(z.looseObject({
  imagesCount: z.number(),
  memberImageGalleryResponseSet: z.array(galleryImage),
}));

export const memberPrivacySchema = apiEnvelope(z.looseObject({
  userId: z.number(),
  showBio: z.boolean(),
  showConnections: z.boolean(),
  showRecommendations: z.boolean(),
  showGallery: z.boolean(),
  showEmail: z.boolean(),
  showAddress: z.boolean(),
  showPaymentSetting: z.boolean(),
  ownProfile: z.boolean(),
  changeUserNameVisibility: z.boolean(),
  userName: nullableString,
}));

export const memberManagePrivacySchema = apiEnvelope(z.looseObject({
  userId: z.number(),
  canViewBio: z.boolean(),
  canEditProfile: z.boolean(),
  showDirectorProfile: z.boolean(),
  showPrivacySetting: z.boolean(),
  showMembershipHistory: z.boolean(),
  showMembershipDetails: z.boolean(),
  canManageTrainingHistory: z.boolean(),
}));

// The edit profile is consumed as an opaque object.
export const memberProfileSchema = apiEnvelope(z.looseObject({}));

export const privacySettingsSchema = apiEnvelope(z.looseObject({
  userId: z.number(),
  memberShowBio: z.string(),
  memberShowConnections: z.string(),
  memberShowRecommendations: z.string(),
  memberShowGallery: z.string(),
  memberShowEmail: z.string(),
  memberShowAddress: z.string(),
  groupNotificationEmailPreference: z.string(),
  emailPreferredCountry: z.number(),
  emailPreferredCountries: z.array(z.unknown()).optional(),
  memberNotificationEmailAddress: nullableString,
  memberForwardMailReceive: z.string(),
  memberForwardMailSent: z.string(),
  memberForwardConnectionRequests: z.string(),
  memberForwardRecommendationRequests: z.string(),
  memberOptOutOfOptionalEmails: z.string(),
  memberShowPublicSites: z.string(),
  memberShowPhoneNumberVisibility: z.string(),
  memberShowMobileNumberVisibility: z.string(),
  memberShowFaxVisibility: z.string(),
  memberShowEmailPublicSites: z.string(),
  memberShowWebsiteVisibility: z.string(),
  memberShowSocialNetworkingLinksVisibility: z.string(),
  memberGdprOptIn: z.string(),
  shareRevenueData: z.string(),
  memberShowAddressPublicSites: z.string(),
  showMemberInNationalWebsite: z.union([z.string(), z.boolean()]).nullable(),
  memberShowTollFreeNumberVisibility: z.string(),
  memberShowDirectNumberVisibility: z.string(),
  canDisplayDetailsOnNationalWebsite: z.boolean(),
  canEditGdprOptIn: z.boolean().optional(),
  canEditShareRevenueData: z.boolean().optional(),
}));

export const professionalDetailsSchema = apiEnvelope(z.looseObject({
  userId: z.number(),
  vatReferenceNumber: nullableString.optional(),
  registeredTaxOffice: nullableString.optional(),
  business: z.string(),
  keywords: z.string(),
  directNumber: nullableString.optional(),
  faxNumber: z.string(),
  tollfreeNumber: nullableString.optional(),
  mobileNumber: nullableString.optional(),
  requiredSpeciality: z.string(),
}));

const idAndName = z.looseObject({ id: z.number(), name: z.string() });
export const paymentSettingsSchema = apiEnvelope(z.looseObject({
  renewalDueDate: z.string(),
  membershipPeriods: z.array(idAndName),
  brRequireAutorenewal: z.boolean(),
  walletServiceURL: z.string(),
}));

export const memberBioSchema = apiEnvelope(z.looseObject({
  memberShowBio: z.boolean().optional(),
  memberUserId: z.number(),
  memberWorkingOn: nullableString,
  memberYearsInBusiness: z.union([z.string(), z.number()]),
  memberPreviousJobs: z.string(),
  memberHobbiesInterests: z.string(),
  memberCityResidence: z.string(),
  memberCityYears: z.union([z.string(), z.number()]),
  memberDesire: z.string(),
  memberSomethingNoOneHereKnowsAboutMe: z.string(),
  memberKeyToSuccess: z.string(),
  memberCommercial1: nullableString,
  memberCommercial2: nullableString,
  memberGoals: nullableString,
  memberAccomplishments: nullableString,
  memberInterests: nullableString,
  memberNetworks: nullableString,
  memberSkills: nullableString,
  memberIdealReferral: nullableString,
  memberTopProduct: nullableString,
  memberTopProblemSolved: nullableString,
  memberMyFavoriteBNIStory: nullableString,
  memberMyIdealReferralPartner: nullableString,
}));

export const memberUpdateMessageSchema = apiEnvelope(z.looseObject({ responseMessage: z.string() }));
export const contactDetailsUpdateSchema = apiEnvelope(z.looseObject({ emailUpdated: z.boolean() }));
export const timezonesSchema = apiEnvelope(z.looseObject({
  timezoneCoordInfoList: z.array(z.looseObject({ timezone: z.string() })),
}));

export const memberLanguagesSchema = apiEnvelope(z.array(memberLookup));
export const memberCountriesSchema = apiEnvelope(z.array(z.looseObject({
  id: z.union([z.string(), z.number()]),
  token: z.string(),
  countryCode: z.string().optional(),
})));
export const availableChapterMembersSchema = apiEnvelope(z.array(idAndName));
