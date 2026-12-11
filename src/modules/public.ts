import type { z } from 'zod';
import { BniHttpError, BniSchemaValidationError } from '../core/errors.js';
import { appendParams, endpoint, readBody, requireWrites } from '../core/request.js';
import { validateWithSchema } from '../core/validation.js';
import {
  publicChapterSearchSchema,
  publicCountryLookupSchema,
  publicInvitationSchema,
  publicVisitorEventSchema,
} from '../schemas/public.js';

export interface PublicModuleOptions {
  fetch?: typeof globalThis.fetch;
  /** Public BNI site origin. Defaults to `https://www.bni.com`. */
  baseUrl?: string;
  timeoutMs?: number;
  /** Defaults to true. When false, JSON responses that fail validation are returned unchanged. */
  strictValidation?: boolean;
}

export interface PublicCoordinates {
  lat: string | number;
  lng: string | number;
}

export interface PublicChapterFinderQuery extends PublicCoordinates {
  l?: string;
  meeting_type?: 'all' | 'ip' | 'po' | 'ph';
  include_coregroups?: 'TRUE' | 'FALSE';
  orderBy?: 'dist' | 'desc';
}

export interface PublicChapterPin {
  id_chapter: string;
  chapter_name: string;
  address: string;
  latitude: string | number;
  longitude: string | number;
  meetingType: 'PERM_ONLINE' | 'TEMP_ONLINE' | 'TEMP_HYBRID' | 'IN_PERSON' | 'PERM_HYBRID';
  membercount: number | string;
  meetingTime: string;
  meetingTimeRaw?: string;
  g_lat?: string;
  g_long?: string;
}

export interface PublicChapterSearchResponse {
  status: number;
  message: PublicChapterPin[];
}

export interface PublicInvitationRequest {
  referrer: string;
  title: string;
  first_name: string;
  last_name: string;
  email_address: string;
  accept_pp_tos: 'true';
  search: string;
  g_lat: string;
  g_long: string;
  prosearch: string;
  pri_cat_id: string;
  sec_cat_id: string;
  phoneCountryCode: string;
  number: string;
  bnic_chapter_id: string;
  membercount: string;
  bnic_chapter_name: string;
  bnic_chapter_lat: string;
  bnic_chapter_long: string;
  visit_date: string;
  meeeting_time: string;
  meeting_type: string;
}

export interface PublicInvitationResponse {
  status: string;
  ics_id: string;
}

export interface PublicVisitorEventResponse {
  success: boolean;
  data: {
    content: {
      event: { title: string };
      links: { url_office365: string; url_google: string };
    };
  };
}

export interface PublicCountryLookupResponse {
  country_code?: string;
}

const ajaxPath = '/wp-admin/admin-ajax.php';

/** The unauthenticated WordPress chapter finder and visitor flow. */
export class PublicModule {
  private readonly fetch: typeof globalThis.fetch;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly strictValidation: boolean;

  constructor({
    fetch = globalThis.fetch, baseUrl = 'https://www.bni.com', timeoutMs = 10_000, strictValidation = true,
  }: PublicModuleOptions = {}) {
    this.fetch = fetch;
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
    this.strictValidation = strictValidation;
  }

  /** Returns the chapter list HTML. @wire STATIC */
  async findChapters({
    lat, lng, l = 'en', meeting_type = 'all', include_coregroups = 'FALSE', orderBy = 'dist',
  }: PublicChapterFinderQuery): Promise<string> {
    const response = await this.post({ action: 'chapter_details', lat, lng, l, meeting_type, include_coregroups, orderBy });
    return response.text();
  }

  /** Returns the chapter pins from the geolocation variant of `chapter_details`. @wire STATIC */
  async locateChapters({ lat, lng }: PublicCoordinates): Promise<PublicChapterSearchResponse> {
    const response = await this.post({
      action: 'chapter_details', lat, lng, meeting_type: 'all', include_coregroups: 'FALSE', orderBy: 'dist',
    }, 'multipart');
    return this.readJson(response, publicChapterSearchSchema);
  }

  /** @wire STATIC */
  async searchChapters({ lat, lng }: PublicCoordinates): Promise<PublicChapterSearchResponse> {
    const response = await this.post({ action: 'search_chapters', lat, lng }, 'multipart');
    return this.readJson(response, publicChapterSearchSchema);
  }

  /** Returns the chapter detail HTML, which can include a member table. @wire STATIC */
  async getChapter(chapterId: string | number): Promise<string> {
    const url = endpoint(this.baseUrl, ajaxPath, { action: 'get_chapter', chapterID: chapterId });
    const response = await this.request(url, { method: 'GET', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    return response.text();
  }

  /** Returns the profession suggestions as HTML. @wire STATIC */
  async searchProfession(profession: string): Promise<string> {
    const response = await this.post({ action: 'search_profession', locale: 'en', profession });
    return response.text();
  }

  /**
   * Submits the visitor form and triggers the invitation email. Requires `allowWrites: true`.
   * @wire STATIC
   */
  async sendInvitation(
    invitation: PublicInvitationRequest,
    { allowWrites = false }: { allowWrites?: boolean } = {},
  ): Promise<PublicInvitationResponse> {
    requireWrites(allowWrites, true, 'POST');
    const response = await this.post({ ...invitation, action: 'send_invitation' });
    return this.readJson(response, publicInvitationSchema);
  }

  /** @wire STATIC */
  async getVisitorEventData(icsId: string): Promise<PublicVisitorEventResponse> {
    const response = await this.post({ action: 'get_visitor_event_data', ics_id: icsId });
    return this.readJson(response, publicVisitorEventSchema);
  }

  /** @wire STATIC */
  async lookupCountry(): Promise<PublicCountryLookupResponse> {
    const response = await this.post({ action: 'ip_lookup_country' });
    return this.readJson(response, publicCountryLookupSchema);
  }

  private async readJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      if (!this.strictValidation || !(error instanceof SyntaxError)) throw error;
      throw new BniSchemaValidationError(ajaxPath, [
        { path: '(root)', code: 'invalid_json', message: 'Expected valid JSON' },
      ], 'text');
    }
    return validateWithSchema(schema, data, ajaxPath, { strict: this.strictValidation });
  }

  private post(fields: Record<string, string | number>, encoding: 'form' | 'multipart' = 'form'): Promise<Response> {
    const url = endpoint(this.baseUrl, ajaxPath);
    if (encoding === 'multipart') {
      const body = new FormData();
      for (const [key, value] of Object.entries(fields)) body.append(key, String(value));
      return this.request(url, { method: 'POST', body });
    }
    const body = new URLSearchParams();
    appendParams(body, fields);
    return this.request(url, { method: 'POST', body, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  }

  private async request(url: URL, init: RequestInit & { method: 'GET' | 'POST' }): Promise<Response> {
    const response = await this.fetch(url, {
      ...init,
      credentials: 'omit',
      redirect: 'manual',
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new BniHttpError(response.status, url.href, init.method, await readBody(response));
    return response;
  }
}
