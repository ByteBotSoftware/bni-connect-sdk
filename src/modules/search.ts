import type { ApiTransport } from '../core/api-transport.js';
import type { ApiEnvelope } from './members.js';
import { advancedSearchSchema, crossChapterSearchSchema } from '../schemas/search.js';

/** @wire LIVE */
export interface AdvancedSearchPayload {
  search_keywords?: string;
  search_tags?: string;
  country?: string;
  first_name?: string | null;
  city?: string;
  last_name?: string | null;
  state?: string | null;
  company_name?: string | null;
  category_id?: string;
  speciality_id?: string;
  locale_code?: string;
  concept_id: 1;
  page_no: number;
  per_page: number;
}

/** @wire LIVE */
export interface AdvancedSearchOptions {
  clientIp?: string;
}

/** @wire LIVE */
export interface SearchResultItem {
  first_name: string;
  last_name: string;
  chapter_name: string;
  company_name: string;
  category: string;
  city: string;
  profile_image_id?: string | null;
  user_id: number;
  connected: boolean;
  speciality: string;
  requested_speciality?: string | null;
}

/** @wire LIVE */
export type AdvancedSearchPage = ApiEnvelope<{
  search_results: SearchResultItem[];
  total_results: number;
  total_pages: number;
}>;

/** @wire LIVE */
export interface CrossChapterSearchRequest {
  company: string;
  firstName: string;
  lastName: string;
  includeMe: false;
  pageNumber: number;
  pageSize: number;
}

/** @wire LIVE */
export interface CrossChapterResultItem {
  idUser: number;
  firstName: string;
  lastName: string;
  chapterName?: string;
  company?: string;
  secondaryCategory?: string;
}

/** @wire LIVE */
export interface CrossChapterSearchContent {
  results: CrossChapterResultItem[];
}

export class SearchModule {
  constructor(private readonly api: ApiTransport) {}

  /** @wire LIVE */
  searchMembersAdvanced(payload: AdvancedSearchPayload, options?: AdvancedSearchOptions): Promise<AdvancedSearchPage> {
    return this.api.post('/connect-search-api/search/member/advanced', {
      schema: advancedSearchSchema,
      body: payload,
      headers: options?.clientIp === undefined ? undefined : { ipaddress: options.clientIp },
      isWrite: false,
    });
  }

  /** @wire LIVE */
  searchCrossChapter(payload: CrossChapterSearchRequest): Promise<ApiEnvelope<CrossChapterSearchContent>> {
    return this.api.post('/member-api/cross-chapter-search', { schema: crossChapterSearchSchema, body: payload, isWrite: false });
  }
}
