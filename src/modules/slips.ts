import { z } from 'zod';
import type { ApiTransport } from '../core/api-transport.js';
import type { LegacyTransport } from '../core/legacy-transport.js';
import type { ApiEnvelope, ViewAsMember } from './members.js';

const slips = '/member-api/slips';

/** @wire LIVE */
export type SlipType = 'ONE_TO_ONE' | 'REFERRAL' | 'TYFCB';

/** @wire STATIC */
export interface ReferralSlipRequest {
  referralPersonName: string;
  cardGiven: boolean;
  callRequired: boolean;
  confidential: boolean;
  address: string;
  phoneNumber: string;
  emailAddress: string;
  comments: string;
  toIdUser: number;
  referralType: string;
  temperature: number;
}

/** @wire STATIC */
export interface TyfcbSlipRequest {
  comments: string;
  fromUser: number | null;
  nonMemberGroup: 'BNI' | 'VISITOR' | 'BNIWEBSITE' | null;
  origin: 'CONNECT';
  referralAmount: number;
  referralType: string;
  repeatBusinessFlag: boolean;
  trackedReferralId: 0;
}

/** @wire STATIC */
export interface OneToOneSlipRequest {
  metWithUserID: number;
  initiatedMeeting: boolean;
  /** Local meeting date and time in YYYY-MM-DDTHH:mm:ss format. */
  dateMet: string;
  location: string;
  comments: string;
  origin: 'CONNECT';
}

/** @wire STATIC */
export interface OneToOneOptions {
  bypassDuplicateCheck?: boolean;
}

/** @wire STATIC */
export interface CeuSlipRequest {
  advancedBniTrainingModuleAttendance: number;
  bniBookByDrIvanMisnerAttendance: number;
  leadershipTeamTrainingAttendance: number;
  memberSuccessProgramAttendance: number;
  otherBniEndorsedNetworkingWorkshopAttendance: number;
  podcastAttendance: number;
  readSuccessNetAttendance: number;
  origin: 'CONNECT';
}

/** @wire LIVE */
export interface CeuDefaultsContent {
  defaultAvailableCEUs: Record<string, { creditsPerCourse: number; [key: string]: unknown }>;
}

/** @wire LIVE Supply dates in the legacy page's locale-specific format. */
export interface TrackingDateRange {
  startDate: string;
  endDate: string;
}

/** @wire LIVE */
export interface TrackedReferralFilter extends TrackingDateRange {
  status?: string;
}

export const TrackingDateRangeResponseSchema = z.object({ message: z.string() });
/** @wire LIVE */
export type TrackingDateRangeResponse = z.infer<typeof TrackingDateRangeResponseSchema>;

// Keep the original cells alongside the projected text rows.
export const TrackedReferralsResponseSchema = z.object({
  trackedReferralDataList: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])).length(7)),
});
/** @wire LIVE */
export interface TrackedReferralsResponse {
  trackedReferralDataList: unknown[][];
}

/** @wire STATIC The serialized legacy edit form. Status 0 is the unset option. */
export interface ReferralTrackingLineEditPayload {
  isFormSubmit: 'true';
  referralTrackingId: string;
  editReferralTrackingTemperature: string;
  TextDateFormat: string;
  TextmaxLimitError: string;
  orgId: string;
  regionId: string;
  orgChapterId: string;
  selectToMember: string;
  referralTrackingStatus: '1' | '2' | '3' | '4' | '5';
  referralTrackingComments: string;
  referralTrackingDate: string;
  contactedOn?: string;
  metOn?: string;
  followedUpOn?: string;
  TextModalSubmit?: string;
  TextModalClose?: string;
  TextModalDelete?: string;
}

/** The legacy form treats any value other than "success", including omission, as failure. */
export const ReferralTrackingLineEditResponseSchema = z.looseObject({ message: z.string().optional() });
export type ReferralTrackingLineEditResponse = z.infer<typeof ReferralTrackingLineEditResponseSchema>;

/** @wire LIVE Column order comes from the legacy DataTable. */
export interface TrackedReferralRow {
  referralName: string;
  email: string;
  phone: string;
  date: string;
  status: string;
  tyfcb: string;
  /** Raw HTML from the server. Treat as untrusted markup. */
  optionsHtml: string;
}

/** @wire LIVE The wire list is retained alongside the positional projection. */
export interface TrackedReferrals extends TrackedReferralsResponse {
  rows: TrackedReferralRow[];
}

const textEntities: Record<string, string> = {
  '&amp;': '&',
  '&apos;': "'",
  '&#39;': "'",
  '&gt;': '>',
  '&lt;': '<',
  '&nbsp;': ' ',
  '&quot;': '"',
};

function cellText(cell: unknown): string {
  if (typeof cell === 'number' || typeof cell === 'boolean') return String(cell);
  if (typeof cell !== 'string') return '';
  return cell
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(?:amp|apos|#39|gt|lt|nbsp|quot);/g, entity => textEntities[entity] ?? entity)
    .trim();
}

export class SlipsModule {
  constructor(private readonly api: ApiTransport, private readonly legacy: LegacyTransport) {}

  /**
   * Server-verified required fields (`400 BAD_REQUEST_DATA`): `toIdUser`, `referralPersonName`
   * (non-empty), `referralType`, `phoneNumber`, `temperature`, `cardGiven`, `callRequired`,
   * and `confidential`.
   * @wire STATIC
   */
  createReferral(payload: ReferralSlipRequest): Promise<unknown> {
    return this.api.put(`${slips}/referral`, { body: payload, isWrite: true });
  }

  /**
   * Server-verified required fields (`400 BAD_REQUEST_DATA`): `referralAmount`, `referralType`,
   * and a selected recipient (`fromUser` or `nonMemberGroup`; server validates `userBeenProvided`).
   * @wire STATIC
   */
  createTyfcb(payload: TyfcbSlipRequest): Promise<unknown> {
    return this.api.put(`${slips}/TYFCB`, { body: payload, isWrite: true });
  }

  /**
   * Server-verified required fields (`400 BAD_REQUEST_DATA`): `metWithUserID`, `initiatedMeeting`,
   * `dateMet`, `location` (non-blank), and `comments`.
   * @wire STATIC
   */
  createOneToOne(payload: OneToOneSlipRequest, options?: OneToOneOptions): Promise<unknown> {
    return this.api.put(`${slips}/one2one`, {
      body: payload,
      headers: options?.bypassDuplicateCheck === true ? { bypassCheck: 'true' } : undefined,
      isWrite: true,
    });
  }

  /**
   * Server-verified validation (`400 BAD_REQUEST_DATA`): at least one CEU attendance count field
   * must be greater than `0`.
   * @wire STATIC
   */
  createCeu(payload: CeuSlipRequest, viewAs?: ViewAsMember): Promise<unknown> {
    return this.api.put(`${slips}/CEU`, { body: payload, query: viewAs, isWrite: true });
  }

  /** @wire LIVE */
  getCeuDefaults(): Promise<ApiEnvelope<CeuDefaultsContent>> {
    return this.api.get(`${slips}/CEU/stats/defaults`);
  }

  /** @wire LIVE */
  async isValidTrackingDateRange({ startDate, endDate }: TrackingDateRange): Promise<boolean> {
    const response = await this.legacy.postFormJson<TrackingDateRangeResponse>(
      '/web/secure/isValidMonthDiff', { startDate, endDate },
      { isWrite: false, schema: TrackingDateRangeResponseSchema },
    );
    return response.message === 'true';
  }

  /** @wire LIVE */
  async listTrackedReferrals({ startDate, endDate, status = '' }: TrackedReferralFilter): Promise<TrackedReferrals> {
    const { trackedReferralDataList } = await this.legacy.postFormJson<TrackedReferralsResponse>(
      '/web/secure/referralTrackingSheetJson', { startDate, endDate, status },
      { isWrite: false, schema: TrackedReferralsResponseSchema },
    );
    const rows = trackedReferralDataList.map(([referralName, email, phone, date, status, tyfcb, optionsHtml]) => ({
      referralName: cellText(referralName),
      email: cellText(email),
      phone: cellText(phone),
      date: cellText(date),
      status: cellText(status),
      tyfcb: cellText(tyfcb),
      optionsHtml: typeof optionsHtml === 'string' ? optionsHtml : '',
    }));
    return { trackedReferralDataList, rows };
  }

  /** @wire STATIC */
  updateTrackedReferral(payload: ReferralTrackingLineEditPayload): Promise<ReferralTrackingLineEditResponse> {
    return this.legacy.postFormJson('/web/secure/referralTrackingLineEdit', { ...payload }, {
      isWrite: true, schema: ReferralTrackingLineEditResponseSchema,
    });
  }
}
