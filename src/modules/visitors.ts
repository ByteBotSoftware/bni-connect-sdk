import type { z } from 'zod';
import type { ApiRequestOptions, ApiTransport } from '../core/api-transport.js';
import type { BniPortal } from '../core/config.js';
import { translationsSchema } from '../schemas/dashboard.js';
import type { MemberCountryItem, MemberLookupItem } from './members.js';
import { coreProfileSchema, memberCountriesSchema, memberLanguagesSchema } from '../schemas/members.js';
import {
  visitorChapterDetailSchema,
  visitorChaptersSchema,
  visitorCountriesSchema,
  visitorDisallowedDatesSchema,
  visitorLanguageSchema,
  visitorMarkingStatusSchema,
  visitorMenuAccessSchema,
  visitorOpaqueContentSchema,
  visitorPortalProfileSchema,
  visitorRegionsSchema,
} from '../schemas/visitors.js';

export type VisitorId = number | string;
export type VisitorOrgRole = 'member' | 'admin';
export type VisitorSearchCriteria = Record<string, unknown>;

export interface VisitorRequestOptions {
  /** Defaults to the Visitor Portal session. Use `identity` for an identity session. */
  portal?: BniPortal;
}

export interface VisitorResponse<T = unknown> {
  content: T;
  metaData?: unknown;
}

export interface VisitorRegistration {
  id?: VisitorId;
  email?: string;
  [field: string]: unknown;
}

export interface VisitorOrgOption {
  id: number;
  name: string;
  type?: string;
  allowed_actions?: string[];
}

export interface VisitorMenuAccess {
  countries: Array<{ id: number; name: string }>;
  regions: Array<{ id: number; parent_id: number; name: string }>;
  chapters: Array<{ id: number; parent_id: number; name: string; allowed_actions: string[] }>;
}

export interface VisitorLanguage {
  languageId: number;
  localeCode: string;
  descriptionKey: string;
  languageOrientation: string | null;
}

export interface VisitorAddress {
  addressLine1: string;
  addressLine2: string;
  city: string;
  county: string;
  countryId: string;
  postcode: string;
  state: string;
}

export interface VisitorPortalProfile {
  restricted: boolean;
  id: number;
  uuid: string;
  username: string;
  profile: {
    gdprOptIn: boolean;
    details: {
      titleId: number | null;
      firstName: string;
      lastName: string;
      companyName: string;
      suffix: string;
      gender: string | null;
      taxReference: string | null;
      registeredTaxOffice: string | null;
      languageId: number;
    };
    contact: {
      emailAddress: string;
      phoneNumber: string;
      directNumber: string | null;
      homeNumber: string | null;
      mobileNumber: string | null;
      pagerNumber: string | null;
      voicemailNumber: string | null;
      tollfreeNumber: string | null;
      faxNumber: string;
      websiteUrl: string;
    };
    address: { main: VisitorAddress; billing: VisitorAddress };
  };
  socialNetworks: Array<{ id: number; url: string }>;
  history: unknown;
}

type ProfileField<T> = { value: T };

export interface VisitorMemberProfile {
  address: Record<string, ProfileField<string>>;
  business: {
    primaryCategory: ProfileField<{ id: number; token: string }>;
    secondaryCategory: ProfileField<string>;
    secondaryCategoryId: number;
    categoriesVersion: number;
    myBusiness: ProfileField<string>;
    keywords: ProfileField<string>;
    companyLogoId: ProfileField<string>;
    companyName: ProfileField<string>;
    workingOn: ProfileField<unknown>;
    translatedPrimaryCategory: ProfileField<string>;
  };
  contact: {
    title: ProfileField<string | null>;
    firstName: ProfileField<string>;
    lastName: ProfileField<string>;
    phoneNumber: ProfileField<string>;
    emailAddress: ProfileField<string>;
    displayName: ProfileField<string>;
    profileImageId: ProfileField<string>;
    [field: string]: ProfileField<unknown>;
  };
  memberInfo: {
    chapter: ProfileField<string>;
    dueDate: ProfileField<string>;
    username: ProfileField<string>;
    memberId: number;
  };
  websiteDomain: string;
  gdprOptIn: boolean;
  socialBiography: Record<string, unknown>;
  userLocale: {
    userId: number;
    languageId: number;
    locale: string;
    orientation: string;
    timezone: string;
  };
  shareRevenueData: string;
}

export interface VisitorChapterDetail {
  id: number;
  name: string;
  phoneNumber: string;
  meetingDay: string;
  meetingTime: string;
  locationName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  countryId: number;
  region: number;
  regionName: string;
  countryName: string;
  directions: string;
  totalMemberCount: number;
  chapterUrl: string;
  visitChapterUrl: string;
  chapterText: string;
  categoryVersion: number;
  onlineApplicationsEnabled: boolean;
  timezone: { id: number; zoneId: string; offset: string };
  streamlineRenewalsEnabled: boolean;
  language: VisitorLanguage;
  defaultLanguage: VisitorLanguage;
  onlineMeetingLink: string;
  meetingType: string;
  chapterType: string;
  crossChapterSearch: boolean;
  meetingTypeText: string;
  meetingTypeToken: string;
  meetingDuration: number;
}

export interface VisitorMeetingFormatQuery {
  month: number | string;
  year: number | string;
  locale: string;
}

export interface VisitorMarkingStatus {
  id: VisitorId;
  markingAttendedStatus?: 'COMPLETE' | 'PENDING' | 'TIMEOUT' | null;
}

const orgPaths = {
  member: '/visitor/v1/member/availableorg',
  admin: '/visitor/v1/admin/orgmenuaccess',
} as const;
const adminRegistrationPath = '/visitor/v1/admin/visitor-registration';
const signupRegistrationPath = '/visitor/v1/visitor-signup/registration';

/** Visitor Portal endpoints. Create and refresh sessions through `ApiTransport.auth`. */
export class VisitorsModule {
  constructor(private readonly api: ApiTransport) {}

  /** @wire STATIC */
  listCountries(role: VisitorOrgRole, options?: VisitorRequestOptions) {
    return this.get<{ countries: VisitorOrgOption[] }>(`${orgPaths[role]}/countries`, visitorCountriesSchema, options);
  }

  /** @wire STATIC */
  listRegions(countryId: VisitorId, role: VisitorOrgRole, options?: VisitorRequestOptions) {
    const segment = role === 'admin' ? 'allregions' : 'regions';
    return this.get<{ regions: VisitorOrgOption[] }>(
      `${orgPaths[role]}/country/${encodeURIComponent(countryId)}/${segment}`, visitorRegionsSchema, options,
    );
  }

  /** @wire STATIC */
  listChapters(regionId: VisitorId, role: VisitorOrgRole, options?: VisitorRequestOptions) {
    const segment = role === 'admin' ? 'allchapters' : 'chapters';
    return this.get<{ chapters: VisitorOrgOption[] }>(
      `${orgPaths[role]}/region/${encodeURIComponent(regionId)}/${segment}`, visitorChaptersSchema, options,
    );
  }

  /** @wire STATIC */
  searchVisitors(criteria: VisitorSearchCriteria, options?: VisitorRequestOptions) {
    return this.api.post<VisitorResponse>(`${adminRegistrationPath}/search`, {
      schema: visitorOpaqueContentSchema,
      portal: options?.portal ?? 'visitor', body: criteria, isWrite: false,
    });
  }

  /** @wire LIVE */
  getPortalProfile(options?: VisitorRequestOptions) {
    return this.get<VisitorPortalProfile>('/core-api/portal/profile', visitorPortalProfileSchema, options);
  }

  /** @wire LIVE */
  getMemberProfile(options?: VisitorRequestOptions) {
    // Both portals use this endpoint. Preserve the visitor type's open profile field maps.
    return this.get<VisitorMemberProfile>(
      '/core-api/profile', coreProfileSchema as z.ZodType<VisitorResponse<VisitorMemberProfile>>, options,
    );
  }

  /** @wire LIVE */
  getChapterDetail(chapterId: VisitorId, options?: VisitorRequestOptions) {
    return this.get<VisitorChapterDetail>('/core-api/chapter-detail', visitorChapterDetailSchema, options, {
      query: { 'chapter-id': chapterId },
    });
  }

  /** @wire STATIC */
  getVisitor(id: VisitorId, options?: VisitorRequestOptions) {
    return this.get(`${adminRegistrationPath}/${encodeURIComponent(id)}`, visitorOpaqueContentSchema, options);
  }

  /** @wire STATIC */
  getSignupRegistration(id: VisitorId, options?: VisitorRequestOptions) {
    return this.get(`${signupRegistrationPath}/${encodeURIComponent(id)}`, visitorOpaqueContentSchema, options);
  }

  /** @wire STATIC */
  updateSignupRegistration(id: VisitorId, registration: VisitorRegistration, options?: VisitorRequestOptions) {
    return this.write('put', `${signupRegistrationPath}/${encodeURIComponent(id)}`, registration, options);
  }

  /** @wire LIVE */
  listTitles(options?: VisitorRequestOptions) {
    return this.get('/core-api/data/titles', visitorOpaqueContentSchema, options);
  }

  /** @wire LIVE */
  listLanguages(options?: VisitorRequestOptions) {
    return this.get<MemberLookupItem[]>('/core-api/data/languages', memberLanguagesSchema, options);
  }

  /** @wire LIVE */
  listReferenceCountries(options?: VisitorRequestOptions) {
    return this.get<MemberCountryItem[]>('/core-api/data/countries', memberCountriesSchema, options);
  }

  /** @wire LIVE */
  getTranslations(locale: string, options?: VisitorRequestOptions) {
    return this.get<{ translations: Record<string, string> }>('/visitor/v1/translations', translationsSchema, options, {
      query: { locale },
    });
  }

  /** @wire LIVE */
  getCategories(countryId: VisitorId, locale: string, options?: VisitorRequestOptions) {
    return this.get('/core-api/categories/primarySecondary/countryversion', visitorOpaqueContentSchema, options, {
      query: { countryId, locale },
    });
  }

  /** @wire LIVE */
  listVisitorSubtypes(options?: VisitorRequestOptions) {
    return this.get('/visitor/v1/visitor-subtype', visitorOpaqueContentSchema, options);
  }

  /**
   * Uses the member route when the registration email matches the portal profile email.
   * @wire STATIC
   */
  createVisitor(
    registration: VisitorRegistration & { email: string },
    profileEmail: string,
    options?: VisitorRequestOptions,
  ) {
    const path = registration.email.toLowerCase() === profileEmail.toLowerCase()
      ? '/visitor/v1/member/visitor-registration'
      : adminRegistrationPath;
    return this.write('post', path, registration, options);
  }

  /** @wire STATIC */
  updateVisitor(registration: VisitorRegistration & { id: VisitorId }, options?: VisitorRequestOptions) {
    return this.write('put', `${adminRegistrationPath}/${encodeURIComponent(registration.id)}`, registration, options);
  }

  /** @wire STATIC */
  deleteVisitor(id: VisitorId | readonly VisitorId[], options?: VisitorRequestOptions) {
    const idList = typeof id === 'number' || typeof id === 'string' ? [id] : id;
    return this.write('delete', adminRegistrationPath, { idList }, options);
  }

  /** @wire LIVE */
  getLanguage(locale: string, options?: VisitorRequestOptions) {
    return this.get<VisitorLanguage>(`/core-api/public/languages/${encodeURIComponent(locale)}`, visitorLanguageSchema, options);
  }

  /** @wire LIVE */
  getInvitedBy(chapterId: VisitorId, options?: VisitorRequestOptions) {
    return this.get('/visitor/v1/visitor-chapter/invited-by', visitorOpaqueContentSchema, options, {
      query: { chapter_id: chapterId },
    });
  }

  /** @wire STATIC */
  markAttended(putMarkAttendanceRequestList: readonly unknown[], options?: VisitorRequestOptions) {
    return this.write('put', `${adminRegistrationPath}/mark-attended`, { putMarkAttendanceRequestList }, options);
  }

  /** @wire LIVE */
  getMenuAccessForChapter(chapterId: VisitorId, options?: VisitorRequestOptions) {
    return this.get<VisitorMenuAccess>('/visitor/v1/admin/menuaccessforchapter', visitorMenuAccessSchema, options, {
      query: { chapter_id: chapterId },
    });
  }

  /** @wire LIVE */
  getMeetingFormat(chapterId: VisitorId, { month, year, locale }: VisitorMeetingFormatQuery, options?: VisitorRequestOptions) {
    return this.get(
      `/core-api/public/chapters/${encodeURIComponent(chapterId)}/meeting-format`, visitorOpaqueContentSchema, options,
      { query: { month, year, locale }, excludeAuth: true },
    );
  }

  /** @wire STATIC */
  updateStatus(idList: readonly VisitorId[], options?: VisitorRequestOptions) {
    return this.api.put<VisitorResponse<VisitorMarkingStatus[]>>(`${adminRegistrationPath}/update-marking-status`, {
      portal: options?.portal ?? 'visitor', body: { idList }, isWrite: true, schema: visitorMarkingStatusSchema,
    });
  }

  /** @wire LIVE */
  getDisallowedDates(chapterId: VisitorId, options?: VisitorRequestOptions) {
    return this.get<{ disallowedDates: unknown[] }>(
      `/member-api/chapter/${encodeURIComponent(chapterId)}/meetings/disalloweddates`, visitorDisallowedDatesSchema, options,
      { excludeAuth: true },
    );
  }

  /** @wire STATIC */
  searchCrossChapterVisitors(chapterId: VisitorId, criteria: VisitorSearchCriteria, options?: VisitorRequestOptions) {
    return this.api.post<VisitorResponse>('/visitor/v1/visitor-chapter/cross-chapter/search', {
      schema: visitorOpaqueContentSchema,
      portal: options?.portal ?? 'visitor', query: { chapter_id: chapterId }, body: criteria, isWrite: false,
    });
  }

  /** @wire STATIC */
  updateCredentials(credentials: Record<string, unknown>, options?: VisitorRequestOptions) {
    return this.write('put', '/core-api/portal/credentials', credentials, options);
  }

  private get<T = unknown>(
    path: string,
    schema: z.ZodType<VisitorResponse<T>>,
    options?: VisitorRequestOptions,
    request?: Pick<ApiRequestOptions, 'query' | 'excludeAuth'>,
  ): Promise<VisitorResponse<T>> {
    return this.api.get(path, { ...request, portal: options?.portal ?? 'visitor', schema });
  }

  private write<T = unknown>(
    method: 'post' | 'put' | 'delete',
    path: string,
    body: unknown,
    options?: VisitorRequestOptions,
  ): Promise<T> {
    return this.api[method](path, { portal: options?.portal ?? 'visitor', body, isWrite: true });
  }
}
