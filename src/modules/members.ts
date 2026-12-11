import type { ApiTransport } from '../core/api-transport.js';
import type { SlipType } from './slips.js';
import {
  availableChapterMembersSchema,
  contactDetailsUpdateSchema,
  coreProfileSchema,
  memberBioSchema,
  memberCountriesSchema,
  memberHomeSchema,
  memberImageGallerySchema,
  memberLanguagesSchema,
  memberManagePrivacySchema,
  memberPrivacySchema,
  memberProfileSchema,
  memberTrainingsSchema,
  memberUpdateMessageSchema,
  membershipDurationSchema,
  messageInfoSchema,
  paymentSettingsSchema,
  privacySettingsSchema,
  professionalDetailsSchema,
  profileCompleteSchema,
  timezonesSchema,
} from '../schemas/members.js';

const member = '/member-api/v2';

/** @wire LIVE */
export interface ApiEnvelope<T> {
  content: T;
}

/** @wire STATIC Read requests can carry either or both view-as identifiers. */
export type ViewAsMember = { uuId?: string; memberId?: string | number };

/** @wire LIVE */
export interface ProfileValue<T> {
  value: T;
}

/** @wire STATIC */
export interface MemberAddress {
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  country: string;
  postcode: string;
}

/** @wire LIVE */
export interface CoreProfileContent {
  address: { [Field in keyof MemberAddress]: ProfileValue<MemberAddress[Field]> };
  business: {
    primaryCategory: ProfileValue<{ id: number; token: string }>;
    secondaryCategory: ProfileValue<string>;
    secondaryCategoryId: number;
    categoriesVersion: number;
    myBusiness: ProfileValue<string>;
    keywords: ProfileValue<string>;
    companyLogoId: ProfileValue<string>;
    companyName: ProfileValue<string>;
    workingOn: ProfileValue<string | null>;
    translatedPrimaryCategory: ProfileValue<string>;
  };
  contact: {
    title: ProfileValue<string | null>;
    firstName: ProfileValue<string>;
    lastName: ProfileValue<string>;
    phoneNumber: ProfileValue<string>;
    mobileNumber: ProfileValue<string | null>;
    homeNumber: ProfileValue<string | null>;
    directNumber: ProfileValue<string | null>;
    pagerNumber: ProfileValue<string | null>;
    voicemailNumber: ProfileValue<string | null>;
    tollfreeNumber: ProfileValue<string | null>;
    faxNumber: ProfileValue<string>;
    emailAddress: ProfileValue<string>;
    websiteUrl: ProfileValue<string>;
    displayName: ProfileValue<string>;
    profileImageId: ProfileValue<string>;
    cmsProfileUrl: ProfileValue<string>;
  };
  memberInfo: {
    chapter: ProfileValue<string>;
    dueDate: ProfileValue<string>;
    username: ProfileValue<string>;
    memberId: number;
  };
  websiteDomain: string;
  gdprOptIn: boolean;
  socialBiography: {
    cityOfResidence: string;
    desire: string;
    hobbiesInterests: string;
    keyToSuccess: string;
    mySecret: string;
    pets: string;
    previousJobTypes: string;
    yearsInBusiness: number;
    yearsOfResidence: number;
  };
  userLocale: { userId: number; languageId: number; locale: string; orientation: string; timezone: string };
  shareRevenueData: string;
}

/** @wire LIVE */
export interface MemberHomeContent {
  userId: number | null;
  title: string | null;
  displayName: string;
  profileImageId: string;
  roleInfo: string;
  phoneNumber: string;
  home: string | null;
  directNumber: string | null;
  pagerNumber: string | null;
  voicemailNumber: string | null;
  tollfreeNumber: string | null;
  faxNumber: string;
  emailAddress: string;
  websiteUrl: string;
  networkLinks: Record<string, unknown>;
  primaryCategory: string;
  secondaryCategory: string;
  requiredSpeciality: string;
  companyName: string;
  mobileNumber: string | null;
  business: string;
  keywords: string;
  firstName: string;
  lastName: string;
  suffix: string | null;
  userName: string | null;
  language: unknown;
  timezone: unknown;
  address: MemberAddress & { countryName: string };
  billingAddress: MemberAddress | null;
  displayAddressOnPublicProfile: boolean | null;
  quickCopyAddress: unknown;
  emailVerificationText: string | null;
  networkOptions: unknown;
  memberChapter: string;
  memberChapterId: number;
  mspStatus: boolean;
  titles: unknown;
  selectedTitle: unknown;
  ownProfile: boolean;
  memberId: number | null;
  accountBlockedMessage: string | null;
  accountBlocked: boolean;
  canEditName: boolean;
  emailVerified: boolean;
  emailBlocked: boolean;
}

/** @wire LIVE */
export interface ProfileCompleteContent {
  uuid: string;
  personalDetailsScore: number;
  personalDetailsMissing: string[];
  professionalDetailsScore: number;
  professionalDetailsMissing: string[];
  myBioScore: number;
  myBioMissing: string[];
}

/** @wire LIVE */
export interface MembershipDurationContent {
  membershipDuration: string;
}

/** @wire LIVE */
export interface MemberTraining {
  idMembershipTraining: number;
  idEventType: number;
  eventType: string;
  attendedOn: string;
  eventName: string;
  trainingYear: number;
}

/** @wire LIVE */
export interface MemberTrainingsContent {
  membershipTrainingDetailResponse: MemberTraining[];
}

/** @wire STATIC */
export interface MemberGalleryImage {
  title: string;
  description: string;
  thumbnailImageObjectId: string;
  originalImageObjectId: string;
  picId: string;
}

/** @wire LIVE The gallery was empty in the capture. Item fields are static. */
export interface MemberImageGalleryContent {
  imagesCount: number;
  memberImageGalleryResponseSet: MemberGalleryImage[];
}

/** @wire LIVE */
export interface MemberPrivacyContent {
  userId: number;
  showBio: boolean;
  showConnections: boolean;
  showRecommendations: boolean;
  showGallery: boolean;
  showEmail: boolean;
  showAddress: boolean;
  showPaymentSetting: boolean;
  ownProfile: boolean;
  changeUserNameVisibility: boolean;
  userName: string | null;
}

/** @wire LIVE */
export interface MemberManagePrivacyContent {
  userId: number;
  canViewBio: boolean;
  canEditProfile: boolean;
  showDirectorProfile: boolean;
  showPrivacySetting: boolean;
  showMembershipHistory: boolean;
  showMembershipDetails: boolean;
  canManageTrainingHistory: boolean;
}

/** @wire LIVE The edit profile response is stored whole by BNI Connect. */
export type MemberProfileContent = Record<string, unknown>;

/** @wire STATIC */
export interface PrivacySettingsUpdate {
  userId: number;
  memberShowBio: string;
  memberShowConnections: string;
  memberShowRecommendations: string;
  memberShowGallery: string;
  memberShowEmail: string;
  memberShowAddress: string;
  groupNotificationEmailPreference: string;
  emailPreferredCountry: number;
  memberNotificationEmailAddress: string | null;
  memberForwardMailReceive: string;
  memberForwardMailSent: string;
  memberForwardConnectionRequests: string;
  memberForwardRecommendationRequests: string;
  memberOptOutOfOptionalEmails: string;
  memberShowPublicSites: string;
  memberShowPhoneNumberVisibility: string;
  memberShowMobileNumberVisibility: string;
  memberShowFaxVisibility: string;
  memberShowEmailPublicSites: string;
  memberShowWebsiteVisibility: string;
  memberShowSocialNetworkingLinksVisibility: string;
  memberGdprOptIn: string;
  shareRevenueData: string;
  memberShowAddressPublicSites: string;
  showMemberInNationalWebsite: string | boolean | null;
  memberShowTollFreeNumberVisibility: string;
  memberShowDirectNumberVisibility: string;
}

/** @wire LIVE */
export interface PrivacySettingsContent extends PrivacySettingsUpdate {
  canDisplayDetailsOnNationalWebsite: boolean;
  canEditGdprOptIn?: boolean;
  canEditShareRevenueData?: boolean;
  emailPreferredCountries?: unknown[];
}

/** @wire STATIC */
export interface MemberUpdateMessage {
  responseMessage: string;
}

/** @wire LIVE */
export interface ProfessionalDetailsUpdate {
  userId: number;
  vatReferenceNumber?: string | null;
  registeredTaxOffice?: string | null;
  business: string;
  keywords: string;
  directNumber?: string | null;
  faxNumber: string;
  tollfreeNumber?: string | null;
  mobileNumber?: string | null;
  requiredSpeciality: string;
}

/** @wire STATIC */
export interface PaymentSettingsUpdate {
  userId: number;
  renewalDueDate: string;
  selectedMembershipTerm: string;
  autoRenewalOptedIn: boolean;
}

/** @wire LIVE */
export interface PaymentSettingsContent {
  renewalDueDate: string;
  membershipPeriods: { id: number; name: string }[];
  brRequireAutorenewal: boolean;
  walletServiceURL: string;
}

/** @wire STATIC Bio, TOPS, GAINS, and Weekly Presentations share one update. */
export interface BioUpdate {
  memberUserId: number;
  memberWorkingOn: string;
  memberYearsInBusiness: string;
  memberPreviousJobs: string;
  memberHobbiesInterests: string;
  memberCityResidence: string;
  memberCityYears: string;
  memberDesire: string;
  memberSomethingNoOneHereKnowsAboutMe: string;
  memberKeyToSuccess: string;
  memberCommercial1: string;
  memberCommercial2: string;
  memberGoals: string;
  memberAccomplishments: string;
  memberInterests: string;
  memberNetworks: string;
  memberSkills: string;
  memberIdealReferral: string;
  memberTopProduct: string;
  memberTopProblemSolved: string;
  memberMyFavoriteBNIStory: string;
  memberMyIdealReferralPartner: string;
}

/** @wire LIVE */
export interface BioContent {
  memberShowBio?: boolean;
  memberUserId: number;
  memberWorkingOn: string | null;
  memberYearsInBusiness: string | number;
  memberPreviousJobs: string;
  memberHobbiesInterests: string;
  memberCityResidence: string;
  memberCityYears: string | number;
  memberDesire: string;
  memberSomethingNoOneHereKnowsAboutMe: string;
  memberKeyToSuccess: string;
  memberCommercial1: string | null;
  memberCommercial2: string | null;
  memberGoals: string | null;
  memberAccomplishments: string | null;
  memberInterests: string | null;
  memberNetworks: string | null;
  memberSkills: string | null;
  memberIdealReferral: string | null;
  memberTopProduct: string | null;
  memberTopProblemSolved: string | null;
  memberMyFavoriteBNIStory: string | null;
  memberMyIdealReferralPartner: string | null;
}

/** @wire LIVE */
export interface MessageInfoContent {
  inboxMessageCount: number;
}

/** @wire LIVE */
export interface TimezonesContent {
  timezoneCoordInfoList: { timezone: string; [key: string]: unknown }[];
}

/** @wire STATIC */
export interface AddressUpdate {
  userId: number;
  billingSocialAddress: MemberAddress;
  socialAddress: MemberAddress;
}

/** @wire STATIC */
export interface ContactDetailsUpdate {
  userId: number;
  phoneNumber: string;
  mobileNumber: string;
  emailAddress: string;
  websiteUrl: string;
  networkLinks: Record<string, string>;
  home: string;
  pagerNumber: string;
  voicemailNumber: string;
}

/** @wire STATIC */
export interface ContactDetailsUpdateContent {
  emailUpdated: boolean;
}

/** @wire STATIC */
export interface ProfileDetailsUpdate {
  userId: number;
  titleId: number;
  suffix: string;
  gender: string;
}

/** @wire STATIC */
export interface NameChangeUpdate {
  userId: number;
  newFirstName: string;
  newLastName: string;
  reasonForChange: string;
  existingFirstName: string;
  existingLastName: string;
}

/** @wire STATIC */
export interface UserProfileUpdate {
  userId: number;
  language: string;
  timeZoneCode: string;
}

/** @wire STATIC */
export interface CompanyNameChangeUpdate {
  userId: string | number;
  existingName: string;
  newName: string;
  changeReason: string;
}

/** @wire STATIC */
export type CredentialsUpdate = { emailAddress: string } & (
  | { username: string; currentPassword: null; newPassword: null; confirmPassword: null }
  | { username: null; currentPassword: string; newPassword: string; confirmPassword: string }
);

/** @wire LIVE */
export interface MemberLookupItem {
  id: number;
  token: string;
}

/** @wire LIVE */
export interface MemberCountryItem {
  id: string | number;
  token: string;
  countryCode?: string;
}

/** @wire STATIC */
export type ProfileImageType = 'COMPANY' | 'PROFILE';

/** @wire STATIC */
export interface GalleryDeleteBody {
  actualImageObjectId: string;
  thumbImageObjectId: string;
  pictureGalleryId: string;
}

/** @wire LIVE */
export interface AvailableChapterMembersOptions {
  alphabetical?: boolean;
  validateMemberStatus?: boolean;
  includeNonMembers?: boolean;
  slipType?: SlipType;
}

/** @wire LIVE */
export interface AvailableChapterMember {
  id: number;
  name: string;
}

export class MembersModule {
  constructor(private readonly api: ApiTransport) {}

  /** @wire LIVE */
  getCoreProfile(): Promise<ApiEnvelope<CoreProfileContent>> {
    return this.api.get('/core-api/profile', { schema: coreProfileSchema });
  }

  /** @wire LIVE */
  getHome(viewAs?: ViewAsMember): Promise<ApiEnvelope<MemberHomeContent>> {
    return this.api.get(`${member}/home`, { schema: memberHomeSchema, query: viewAs });
  }

  /** @wire LIVE */
  getProfile(viewAs?: ViewAsMember): Promise<ApiEnvelope<MemberProfileContent>> {
    return this.api.get(`${member}/profile`, { schema: memberProfileSchema, query: viewAs });
  }

  /** @wire LIVE */
  getProfileComplete(viewAs?: ViewAsMember): Promise<ApiEnvelope<ProfileCompleteContent>> {
    return this.api.get(`${member}/profile-complete`, { schema: profileCompleteSchema, query: viewAs });
  }

  /** @wire LIVE */
  getBio(viewAs?: ViewAsMember): Promise<ApiEnvelope<BioContent>> {
    return this.api.get(`${member}/bio`, { schema: memberBioSchema, query: viewAs });
  }

  /** @wire STATIC */
  updateBio(payload: BioUpdate): Promise<ApiEnvelope<MemberUpdateMessage>> {
    return this.api.post(`${member}/bio`, { schema: memberUpdateMessageSchema, body: payload, isWrite: true });
  }

  /** @wire LIVE */
  getPrivacy(viewAs?: ViewAsMember): Promise<ApiEnvelope<MemberPrivacyContent>> {
    return this.api.get(`${member}/privacy`, { schema: memberPrivacySchema, query: viewAs });
  }

  /** @wire LIVE */
  getManagePrivacy(viewAs?: ViewAsMember): Promise<ApiEnvelope<MemberManagePrivacyContent>> {
    return this.api.get(`${member}/manage-privacy`, { schema: memberManagePrivacySchema, query: viewAs });
  }

  /** @wire LIVE */
  getPrivacySettings(): Promise<ApiEnvelope<PrivacySettingsContent>> {
    return this.api.get(`${member}/privacy-settings`, { schema: privacySettingsSchema });
  }

  /** @wire STATIC */
  updatePrivacy(payload: PrivacySettingsUpdate): Promise<ApiEnvelope<MemberUpdateMessage>> {
    return this.api.put(`${member}/privacy-settings`, { schema: memberUpdateMessageSchema, body: payload, isWrite: true });
  }

  /** @wire LIVE */
  getTrainings(viewAs?: ViewAsMember): Promise<ApiEnvelope<MemberTrainingsContent>> {
    return this.api.get(`${member}/membership-trainings/`, { schema: memberTrainingsSchema, query: viewAs });
  }

  /** @wire LIVE */
  getImageGallery(noOfRecords = 10, viewAs?: ViewAsMember): Promise<ApiEnvelope<MemberImageGalleryContent>> {
    return this.api.get(`${member}/image-gallery`, { schema: memberImageGallerySchema, query: { noOfRecords, uuId: viewAs?.uuId } });
  }

  /** @wire LIVE */
  getMembershipDuration(viewAs?: ViewAsMember): Promise<ApiEnvelope<MembershipDurationContent>> {
    return this.api.get(`${member}/membership-duration`, { schema: membershipDurationSchema, query: viewAs });
  }

  /** @wire LIVE */
  getAvailableChapterMembers(options: AvailableChapterMembersOptions = {}): Promise<ApiEnvelope<AvailableChapterMember[]>> {
    const { alphabetical, validateMemberStatus, includeNonMembers, slipType } = options;
    const headers = new Headers();
    if (alphabetical !== undefined) headers.set('alphabetical', String(alphabetical));
    if (validateMemberStatus !== undefined) headers.set('validate-member-status', String(validateMemberStatus));
    if (includeNonMembers !== undefined) headers.set('include-non-members', String(includeNonMembers));
    if (slipType !== undefined) headers.set('slip-type', slipType);
    return this.api.get('/member-api/slips/available-members-list', { schema: availableChapterMembersSchema, headers });
  }

  /** @wire LIVE */
  getProfessionalDetails(): Promise<ApiEnvelope<ProfessionalDetailsUpdate>> {
    return this.api.get(`${member}/professional-details`, { schema: professionalDetailsSchema });
  }

  /** @wire STATIC */
  updateProfessionalDetails(payload: ProfessionalDetailsUpdate): Promise<ApiEnvelope<MemberUpdateMessage>> {
    return this.api.put(`${member}/professional-details`, { schema: memberUpdateMessageSchema, body: payload, isWrite: true });
  }

  /** @wire LIVE */
  getPaymentSettings(): Promise<ApiEnvelope<PaymentSettingsContent>> {
    return this.api.get(`${member}/payment-settings`, { schema: paymentSettingsSchema });
  }

  /** @wire STATIC The SPA uses a double slash on this write. */
  updatePaymentSettings(payload: PaymentSettingsUpdate): Promise<unknown> {
    return this.api.put('/member-api//v2/payment-settings', { body: payload, isWrite: true });
  }

  /** @wire LIVE */
  getMessageInfo(viewAs?: ViewAsMember): Promise<ApiEnvelope<MessageInfoContent>> {
    return this.api.get(`${member}/message-info`, { schema: messageInfoSchema, query: viewAs });
  }

  /** @wire LIVE */
  getTimezones(viewAs?: ViewAsMember): Promise<ApiEnvelope<TimezonesContent>> {
    return this.api.get(`${member}/timezones`, { schema: timezonesSchema, query: { 'map-id': 1, uuId: viewAs?.uuId } });
  }

  /** @wire STATIC This GET sends an email. */
  sendVerificationEmail(): Promise<unknown> {
    return this.api.get(`${member}/send-verification-email`, { isWrite: true });
  }

  /** @wire STATIC The SPA uses a double slash on this write. */
  updateAddress(payload: AddressUpdate): Promise<unknown> {
    return this.api.put('/member-api//v2/address', { body: payload, isWrite: true });
  }

  /** @wire STATIC */
  updateContactDetails(payload: ContactDetailsUpdate): Promise<ApiEnvelope<ContactDetailsUpdateContent>> {
    return this.api.put(`${member}/contact-details`, { schema: contactDetailsUpdateSchema, body: payload, isWrite: true });
  }

  /** @wire STATIC */
  updateProfileDetails(payload: ProfileDetailsUpdate): Promise<unknown> {
    return this.api.put(`${member}/profile-details`, { body: payload, isWrite: true });
  }

  /** @wire STATIC */
  requestNameChange(payload: NameChangeUpdate): Promise<unknown> {
    return this.api.put(`${member}/namechange`, { body: payload, isWrite: true });
  }

  /** @wire STATIC */
  updateUserProfile(payload: UserProfileUpdate): Promise<unknown> {
    return this.api.put(`${member}/user-profile`, { body: payload, isWrite: true });
  }

  /** @wire STATIC */
  requestCompanyNameChange(payload: CompanyNameChangeUpdate): Promise<ApiEnvelope<MemberUpdateMessage>> {
    return this.api.put(`${member}/company-name-change`, { schema: memberUpdateMessageSchema, body: payload, isWrite: true });
  }

  /** @wire STATIC */
  updateCredentials(payload: CredentialsUpdate): Promise<unknown> {
    return this.api.put('/core-api/portal/v2/credentials', { body: payload, isWrite: true });
  }

  /** @wire LIVE */
  getLanguages(): Promise<ApiEnvelope<MemberLookupItem[]>> {
    return this.api.get('/core-api/data/languages', { schema: memberLanguagesSchema });
  }

  /** @wire LIVE */
  getCountries(): Promise<ApiEnvelope<MemberCountryItem[]>> {
    return this.api.get('/core-api/data/countries', { schema: memberCountriesSchema });
  }

  /** @wire STATIC */
  deleteProfileImage(imageType: ProfileImageType): Promise<unknown> {
    return this.api.delete('/core-api/profile/delete-image', { headers: { 'image-type': imageType }, isWrite: true });
  }

  /** @wire STATIC */
  deleteGalleryImage(payload: GalleryDeleteBody): Promise<ApiEnvelope<MemberUpdateMessage>> {
    return this.api.delete('/core-api/profile/image-gallery', { schema: memberUpdateMessageSchema, body: payload, isWrite: true });
  }
}
