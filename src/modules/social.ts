import type { z } from 'zod';
import type { ApiTransport } from '../core/api-transport.js';
import type { BniPortal } from '../core/config.js';
import type { RequestParams } from '../core/request.js';
import type { ApiEnvelope } from './members.js';
import { translationsSchema } from '../schemas/dashboard.js';
import {
  connectionCountSchema,
  connectionMemberSearchSchema,
  connectionRequestTemplateSchema,
  connectionRequestsSchema,
  connectionSearchSchema,
  connectionsSchema,
  createGroupSchema,
  groupAccessTypesSchema,
  groupCommentsSchema,
  groupDetailsSchema,
  groupLanguagesSchema,
  groupListSchema,
  groupParticipantsSchema,
  groupTokenSchema,
  groupTopicSchema,
  groupTopicsSchema,
  groupTypesSchema,
  groupUserDataSchema,
  pendingTestimonialsSchema,
  remainingGroupsSchema,
  testimonialCountsSchema,
  testimonialListSchema,
  testimonialMutationSchema,
  testimonialRequestTemplateSchema,
  testimonialStatusSchema,
  userConnectionsSchema,
  userGroupsSchema,
  userTestimonialsSchema,
} from '../schemas/social.js';

const groupsPath = '/groups-api/groups';
const groupsV1 = `${groupsPath}/v1`;
const groupData = `${groupsPath}/data/v1`;
const connectionsPath = '/social-api/connections';
const testimonialsPath = '/social-api/testimonials';
const testimonialsV1 = `${testimonialsPath}/v1`;
const socialTranslations = '/social-api/translations';

/** @wire LIVE */
export interface SocialTranslationsResponse {
  translations: Record<string, string>;
}

/** @wire LIVE */
export interface SocialPageQuery {
  pageNumber: number;
  pageSize: number;
}

/** @wire LIVE */
interface SocialPageSort {
  sorted: boolean;
  unsorted: boolean;
  empty: boolean;
}

/** @wire LIVE */
export interface SocialPage<T> {
  content: T[];
  pageable: {
    sort: SocialPageSort;
    offset: number;
    pageNumber: number;
    pageSize: number;
    paged: boolean;
    unpaged: boolean;
  };
  totalElements: number;
  totalPages: number;
  last: boolean;
  size: number;
  number: number;
  sort: SocialPageSort;
  numberOfElements: number;
  first: boolean;
  empty: boolean;
}

/** @wire LIVE for all-groups. STATIC for my-groups. */
export interface GroupSearchRequest {
  title_desciption: string;
  topics: string;
  creator: string;
  page: number;
  no_of_records: number;
  sort_by: string;
  keywords: string;
}

/** @wire LIVE */
export interface GroupSummary {
  id: number;
  name: string;
  description: string;
  language: string;
  group_type_id: number;
  group_type: string;
  access_type: string;
  formatted_group_start_date: string;
  group_start_date: string;
  owner_id: number;
  owner_photo: string;
  owner_name: string;
  total_topics: number;
  total_comments: number;
  total_participants: number;
  resources: number;
  last_comment_id: number;
  last_comment_name: string;
  last_comment_date: string;
  formatted_last_post_date: string;
  comments_in_last_n_days: null;
  is_owner: boolean;
  is_participant: boolean;
  is_moderator: boolean;
  can_display_group: boolean;
  /** @wire STATIC */
  group_pic?: string;
  /** @wire STATIC */
  is_group_coordinator?: boolean;
}

/** @wire LIVE for an empty user-groups list and populated all-groups. */
export interface GroupList<T = GroupSummary> {
  groups: T[];
  total_records: number;
}

/** @wire LIVE */
export interface RemainingGroupsResponse {
  remaining_allowed_groups: number;
}

/** @wire STATIC */
export interface GroupDataItem {
  id?: number;
  name?: string;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface EditGroupRequest {
  group_name: string;
  group_description: string;
  group_type: number;
  access_type: number;
  language: number;
}

/** @wire STATIC */
export interface GroupInviteRequest {
  invitee_contacts: { id: number }[];
}

/** @wire STATIC */
export interface CreateGroupRequest extends EditGroupRequest, GroupInviteRequest {}

/** @wire STATIC */
export interface CreateGroupResponse {
  group_id: number;
  token?: string;
}

/** @wire STATIC Translation token returned by a group operation. */
export interface GroupTokenResponse {
  token: string;
}

/** @wire STATIC */
export interface GroupDetail {
  id: number;
  name: string;
  description?: string;
  access_type?: string;
  is_owner?: boolean;
  is_participant?: boolean;
  is_moderator?: boolean;
  is_group_coordinator?: boolean;
  group_pic?: string;
  total_topics?: number;
  total_participants?: number;
  total_comments?: number;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface GroupUserData {
  display: boolean;
  is_owner: boolean;
  is_owner_appointed: boolean;
  group_name?: string;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface GroupParticipantsRequest {
  page: number;
  no_of_records: number;
  keywords?: string;
}

/** @wire STATIC */
export interface GroupParticipant {
  profile_id: number;
  display_name: string;
  role?: string;
  profile_photo?: string;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface GroupParticipantsResponse {
  group_participants: GroupParticipant[];
  group_name: string;
  total_records: number;
}

/** @wire STATIC */
export interface GroupChangeRoleRequest {
  participant_id: number;
  role: 'Moderator' | 'Participant';
}

/** @wire STATIC */
export interface GroupTopicsRequest {
  page: number;
  no_of_records: number;
  sort_by: string;
  topic_keyword_search: string;
  topic_id: string | null;
}

/** @wire LIVE */
export interface GroupTopic {
  topic_id: number;
  topic_name: string;
  topic_description?: string;
  posted_by: string;
  profile_id: number;
  profile_photo?: string | null;
  posted_on: string;
  total_comments: number;
  is_edit: boolean;
  is_delete: boolean;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface GroupTopicsResponse {
  topics: GroupTopic[];
  total_records: number;
}

/** @wire LIVE Also the response content for a single topic. */
export interface GroupTopicBody {
  topic_name: string;
  topic_description: string;
  profile_photo?: string | null;
}

/** @wire STATIC */
export interface GroupCommentsRequest {
  page: number;
  no_of_records: number;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface GroupComment {
  comment_id?: number;
  profile_id?: number;
  posted_by?: string;
  comment_description?: string;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface GroupCommentsResponse {
  comments: GroupComment[];
  total_comments: number;
}

/** @wire STATIC */
export interface GroupCommentBody {
  comment_description: string;
}

/** @wire STATIC */
export interface ReportGroupCommentRequest {
  comment_id: number;
  reason: string;
}

/** @wire STATIC */
export interface SearchConnectionsQuery extends SocialPageQuery {
  searchContacts?: string;
}

/** @wire LIVE for user-connections profile items. */
export interface ConnectionSummary {
  name: string;
  connectionUser: number;
  profileImage: string;
  profession: string;
  secondaryCategory: string;
  chapterName: string;
  phoneNumber: string;
  address: string;
  requestSentDate: null;
  requestMessage: null;
  chapterId: number;
  requiredSpeciality: string;
  sameChapterMember: boolean;
}

/** @wire STATIC */
export interface ConnectionSearchPage {
  content: ConnectionSummary[];
  totalElements: number;
  totalPages: number;
  [key: string]: unknown;
}

export class GroupsApi {
  constructor(private readonly api: ApiTransport, private readonly portal: BniPortal = 'groups') {}

  /** @wire LIVE */
  getTranslations(locale: string): Promise<ApiEnvelope<SocialTranslationsResponse>> {
    return this.get(`${groupsPath}/translations`, translationsSchema, { locale });
  }

  /** @wire LIVE */
  getGroupTypes(): Promise<ApiEnvelope<GroupDataItem[]>> {
    return this.get(`${groupData}/group-types`, groupTypesSchema);
  }

  /** @wire LIVE */
  getAccessTypes(): Promise<ApiEnvelope<{ access_types: GroupDataItem[] }>> {
    return this.get(`${groupData}/access-types`, groupAccessTypesSchema);
  }

  /** @wire LIVE */
  getLanguages(): Promise<ApiEnvelope<{ languages: GroupDataItem[] }>> {
    return this.get(`${groupData}/languages`, groupLanguagesSchema);
  }

  /** @wire LIVE */
  getRemainingGroups(): Promise<ApiEnvelope<RemainingGroupsResponse>> {
    return this.get(`${groupData}/remaining-groups`, remainingGroupsSchema);
  }

  /** @wire LIVE */
  listAllGroups(body: GroupSearchRequest): Promise<ApiEnvelope<GroupList>> {
    return this.post(`${groupsV1}/all-groups`, groupListSchema, false, body);
  }

  /** @wire LIVE */
  listMyGroups(body: GroupSearchRequest): Promise<ApiEnvelope<GroupList>> {
    return this.post(`${groupsV1}/my-groups`, groupListSchema, false, body);
  }

  /** @wire LIVE Item structure was unobserved in the empty response. */
  listUserGroups(userId: number, body: SocialPageQuery): Promise<ApiEnvelope<GroupList<unknown>>> {
    return this.post(`${groupsV1}/user-groups`, userGroupsSchema, false, body, { userId });
  }

  /** @wire STATIC */
  createGroup(body: CreateGroupRequest): Promise<ApiEnvelope<CreateGroupResponse>> {
    return this.post(`${groupsV1}/add-group`, createGroupSchema, true, body);
  }

  /** @wire STATIC */
  editGroup(groupId: number, body: EditGroupRequest): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.api.put<ApiEnvelope<GroupTokenResponse>>(`${groupsV1}/edit-group/${groupId}`, {
      schema: groupTokenSchema,
      portal: this.portal, body, isWrite: true,
    });
  }

  /** @wire LIVE */
  getGroupDetails(groupId: number): Promise<ApiEnvelope<{ group: GroupDetail }>> {
    return this.get(`${groupsV1}/group/${groupId}/details`, groupDetailsSchema);
  }

  /** @wire STATIC */
  joinGroup(groupId: number, invitedBy?: string | number): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/join-group`, groupTokenSchema, true, undefined, { 'invited-by': invitedBy });
  }

  /** @wire STATIC */
  leaveGroup(groupId: number): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/leave-group`, groupTokenSchema, true);
  }

  /** @wire STATIC */
  deleteGroup(groupId: number): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.delete(`${groupsV1}/${groupId}/delete`);
  }

  /** @wire LIVE */
  listParticipants(groupId: number, body: GroupParticipantsRequest): Promise<ApiEnvelope<GroupParticipantsResponse>> {
    return this.post(`${groupsV1}/${groupId}/view-participants`, groupParticipantsSchema, false, body);
  }

  /** @wire STATIC */
  changeOwner(groupId: number, newOwnerId: number): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/change-owner/${newOwnerId}`, groupTokenSchema, true);
  }

  /** @wire STATIC */
  changeRole(groupId: number, body: GroupChangeRoleRequest): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/change-role`, groupTokenSchema, true, body);
  }

  /** @wire STATIC */
  removeParticipant(groupId: number, participantId: number): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.delete(`${groupsV1}/${groupId}/participants/${participantId}`);
  }

  /** @wire STATIC */
  inviteParticipants(groupId: number, body: GroupInviteRequest): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/invite-participants`, groupTokenSchema, true, body);
  }

  /** @wire STATIC */
  claimRole(groupId: number, role: 'owner' | 'moderator'): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/assign-role/${role}`, groupTokenSchema, true);
  }

  /** @wire LIVE */
  getGroupUserData(groupId: number): Promise<ApiEnvelope<GroupUserData>> {
    return this.get(`${groupsV1}/${groupId}/group-user-data`, groupUserDataSchema);
  }

  /** @wire LIVE */
  listTopics(groupId: number, body: GroupTopicsRequest): Promise<ApiEnvelope<GroupTopicsResponse>> {
    return this.post(`${groupsV1}/${groupId}/topics`, groupTopicsSchema, false, body);
  }

  /** @wire LIVE */
  getTopic(topicId: number): Promise<ApiEnvelope<GroupTopicBody>> {
    return this.get(`${groupsV1}/topics/${topicId}`, groupTopicSchema);
  }

  /** @wire STATIC */
  createTopic(groupId: number, body: GroupTopicBody): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/topics/create`, groupTokenSchema, true, body);
  }

  /** @wire STATIC */
  updateTopic(topicId: number, body: GroupTopicBody): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.api.put<ApiEnvelope<GroupTokenResponse>>(`${groupsV1}/topics/${topicId}/update`, {
      schema: groupTokenSchema,
      portal: this.portal, body, isWrite: true,
    });
  }

  /** @wire STATIC */
  deleteTopic(topicId: number): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.delete(`${groupsV1}/topics/${topicId}/delete`);
  }

  /** @wire LIVE */
  listComments(topicId: number, body: GroupCommentsRequest): Promise<ApiEnvelope<GroupCommentsResponse>> {
    return this.post(`${groupsV1}/topics/${topicId}/comments`, groupCommentsSchema, false, body);
  }

  /** @wire STATIC */
  createComment(topicId: number, body: GroupCommentBody): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/topics/${topicId}/comments/create`, groupTokenSchema, true, body);
  }

  /** @wire STATIC */
  updateComment(commentId: number, body: GroupCommentBody): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.api.put<ApiEnvelope<GroupTokenResponse>>(
      `${groupsV1}/topics/comments/${commentId}/update`,
      { schema: groupTokenSchema, portal: this.portal, body, isWrite: true },
    );
  }

  /** @wire STATIC */
  deleteComment(commentId: number): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.delete(`${groupsV1}/topics/comments/${commentId}/delete`);
  }

  /** @wire STATIC */
  reportComment(groupId: number, body: ReportGroupCommentRequest): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.post(`${groupsV1}/${groupId}/report-comment`, groupTokenSchema, true, body);
  }

  /** @wire STATIC Invitee picker uses the groups portal for the connections endpoint. */
  searchInviteeConnections(query: SearchConnectionsQuery): Promise<ApiEnvelope<ConnectionSearchPage>> {
    return this.get(`${connectionsPath}/v1`, connectionSearchSchema, { ...query });
  }

  /** @wire STATIC */
  listInviteeConnections(): Promise<ApiEnvelope<ConnectionSummary[]>> {
    return this.get(`${connectionsPath}/user-connections`, connectionsSchema);
  }

  private get<T>(path: string, schema: z.ZodType<ApiEnvelope<T>>, query?: RequestParams): Promise<ApiEnvelope<T>> {
    return this.api.get(path, { portal: this.portal, query, schema });
  }

  private post<T>(
    path: string,
    schema: z.ZodType<ApiEnvelope<T>>,
    isWrite: boolean,
    body?: unknown,
    query?: RequestParams,
  ): Promise<ApiEnvelope<T>> {
    return this.api.post(path, { portal: this.portal, isWrite, body, query, schema });
  }

  private delete(path: string): Promise<ApiEnvelope<GroupTokenResponse>> {
    return this.api.delete(path, {
      portal: this.portal, isWrite: true, schema: groupTokenSchema,
    });
  }
}

/** @wire LIVE */
export interface ConnectionCountResponse {
  myConnections: number;
  sentRequests: number;
  receivedRequests: number;
}

/** @wire STATIC */
export interface SendConnectionRequest {
  userId: number;
  connectionReqBody: string;
}

/** @wire STATIC Fields consumed by the sent and received request cards. */
export interface ConnectionRequestItem {
  connectionUser: number;
  name: string;
  profileImage: string;
  profession: string;
  secondaryCategory: string;
  requiredSpeciality: string;
  chapterName: string;
  [key: string]: unknown;
}

export class ConnectionsApi {
  constructor(private readonly api: ApiTransport, private readonly portal: BniPortal = 'connections') {}

  /** @wire LIVE */
  getConnectionCount(): Promise<ApiEnvelope<ConnectionCountResponse>> {
    return this.get(`${connectionsPath}/connection-count`, connectionCountSchema);
  }

  /** @wire STATIC */
  getRequestTemplate(userId: number): Promise<ApiEnvelope<{ responseBody: string }>> {
    return this.get(`${connectionsPath}/${userId}/request-template`, connectionRequestTemplateSchema);
  }

  /** @wire STATIC */
  async sendConnectionRequest(body: SendConnectionRequest): Promise<void> {
    await this.api.post(`${connectionsPath}/`, {
      portal: this.portal,
      body: { ...body, connectionReqBody: body.connectionReqBody.trim() },
      isWrite: true,
    });
  }

  /** @wire LIVE */
  searchMembers(memberKeyword: string): Promise<ApiEnvelope<Record<string, unknown>[]>> {
    return this.get(`${connectionsPath}/search-member`, connectionMemberSearchSchema, { memberKeyword: memberKeyword.trim() });
  }

  /** @wire LIVE */
  listMyConnections(query: SearchConnectionsQuery): Promise<ApiEnvelope<ConnectionSearchPage>> {
    return this.get(`${connectionsPath}/v1`, connectionSearchSchema, { ...query });
  }

  /** @wire LIVE */
  listUserConnections(userId: number, query: SocialPageQuery): Promise<ApiEnvelope<SocialPage<ConnectionSummary>>> {
    return this.get(`${connectionsPath}/v1/user-connections`, userConnectionsSchema, { ...query, userId });
  }

  /** @wire LIVE */
  listSentRequests(): Promise<ApiEnvelope<ConnectionRequestItem[]>> {
    return this.get(`${connectionsPath}/sent-requests`, connectionRequestsSchema);
  }

  /** @wire LIVE */
  listReceivedRequests(): Promise<ApiEnvelope<ConnectionRequestItem[]>> {
    return this.get(`${connectionsPath}/received-requests`, connectionRequestsSchema);
  }

  /** @wire STATIC */
  async cancelConnectionRequest(requestId: number): Promise<void> {
    await this.api.delete(`${connectionsPath}/delete/request/${requestId}`, {
      portal: this.portal, isWrite: true,
    });
  }

  /** @wire STATIC */
  async removeConnection(connectionUser: number): Promise<void> {
    await this.api.delete(`${connectionsPath}/delete/connection/${connectionUser}`, {
      portal: this.portal, isWrite: true,
    });
  }

  /** @wire STATIC */
  acceptConnectionRequest(requestId: number): Promise<void> {
    return this.respondToRequest(requestId, 'accept');
  }

  /** @wire STATIC */
  declineConnectionRequest(requestId: number): Promise<void> {
    return this.respondToRequest(requestId, 'reject');
  }

  /** @wire STATIC */
  ignoreConnectionRequest(requestId: number): Promise<void> {
    return this.respondToRequest(requestId, 'ignore');
  }

  /** @wire LIVE */
  getTranslations(locale: string): Promise<ApiEnvelope<SocialTranslationsResponse>> {
    return this.get(socialTranslations, translationsSchema, { locale });
  }

  private get<T>(path: string, schema: z.ZodType<ApiEnvelope<T>>, query?: RequestParams): Promise<ApiEnvelope<T>> {
    return this.api.get(path, { portal: this.portal, query, schema });
  }

  private async respondToRequest(requestId: number, status: 'accept' | 'reject' | 'ignore'): Promise<void> {
    await this.api.put(`${connectionsPath}/${requestId}`, {
      portal: this.portal, body: { status }, isWrite: true,
    });
  }
}

/** @wire LIVE */
export interface TestimonialCountsResponse {
  testimonialsReceived: number;
  testimonialsGiven: number;
  testimonialsRequests: number;
}

/** @wire LIVE for received-by-user. @wire STATIC for received. */
export interface ReceivedTestimonialsRequest extends SocialPageQuery {
  filterBy: string;
}

/** @wire STATIC */
export interface TestimonialItem {
  fullName: string;
  imageId: string;
  chapterName: string;
  recommendationDate: string;
  recommendationBody: string;
  canDisplayRecommendation: boolean;
  connectionUser: number;
  [key: string]: unknown;
}

/** @wire STATIC Fields consumed by the pending request card. */
export interface PendingTestimonialItem {
  connectionUser: number;
  displayName: string;
  image?: string | null;
  chapterName?: string | null;
  companyName?: string | null;
  requestSentDate: string;
  bodyText: string;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface TestimonialList<T = TestimonialItem> {
  content: T[];
  totalPages: number;
  [key: string]: unknown;
}

/** @wire STATIC */
export interface TestimonialRequestTemplate {
  responseMessage: string;
  recommendationBody: string;
}

/** @wire STATIC */
export interface TestimonialBody {
  recommendationBody: string;
}

/** @wire STATIC */
export interface TestimonialMutationResponse {
  responseMessage: string;
  token?: string;
}

export class TestimonialsApi {
  constructor(
    private readonly api: ApiTransport,
    private readonly portal: BniPortal = 'testimonials',
    private readonly connectionsPortal: BniPortal = 'connections',
  ) {}

  /** @wire LIVE */
  getTestimonialCounts(): Promise<ApiEnvelope<TestimonialCountsResponse>> {
    return this.api.get<ApiEnvelope<TestimonialCountsResponse>>(`${testimonialsV1}/me`, {
      schema: testimonialCountsSchema,
      portal: this.portal,
    });
  }

  /** @wire LIVE */
  listMyTestimonials(body: ReceivedTestimonialsRequest): Promise<ApiEnvelope<TestimonialList>> {
    return this.api.post<ApiEnvelope<TestimonialList>>(`${testimonialsV1}/received`, {
      schema: testimonialListSchema,
      portal: this.portal, body, isWrite: false,
    });
  }

  /** @wire LIVE Item structure was unobserved in the empty response. */
  listReceivedByUser(userId: number, body: ReceivedTestimonialsRequest): Promise<ApiEnvelope<SocialPage<unknown>>> {
    return this.api.post<ApiEnvelope<SocialPage<unknown>>>(`${testimonialsV1}/received-by-user`, {
      schema: userTestimonialsSchema,
      portal: this.portal, body, query: { userId }, isWrite: false,
    });
  }

  /** @wire LIVE */
  listGivenTestimonials(query: SocialPageQuery): Promise<ApiEnvelope<TestimonialList>> {
    return this.api.get<ApiEnvelope<TestimonialList>>(`${testimonialsV1}/given`, {
      schema: testimonialListSchema,
      portal: this.portal, query: { ...query },
    });
  }

  /** @wire LIVE */
  listPendingTestimonials(query: SocialPageQuery): Promise<ApiEnvelope<TestimonialList<PendingTestimonialItem>>> {
    return this.api.get(`${testimonialsV1}/requests`, {
      schema: pendingTestimonialsSchema,
      portal: this.portal, query: { ...query },
    });
  }

  /** @wire STATIC */
  getTestimonialStatus(requestId: number): Promise<ApiEnvelope<Record<string, unknown>>> {
    return this.api.get<ApiEnvelope<Record<string, unknown>>>(`${testimonialsPath}/status/${requestId}`, {
      schema: testimonialStatusSchema,
      portal: this.connectionsPortal,
    });
  }

  /** @wire STATIC */
  getRequestTemplate(requestId: number): Promise<ApiEnvelope<TestimonialRequestTemplate>> {
    return this.api.get<ApiEnvelope<TestimonialRequestTemplate>>(`${testimonialsPath}/${requestId}/request`, {
      schema: testimonialRequestTemplateSchema,
      portal: this.connectionsPortal,
    });
  }

  /** @wire STATIC The give flow belongs to the connections portal. */
  async createTestimonial(requestId: number, body: TestimonialBody): Promise<void> {
    await this.api.post(`${testimonialsPath}/${requestId}/give`, {
      portal: this.connectionsPortal, body, isWrite: true,
    });
  }

  /** @wire STATIC The ask flow belongs to the connections portal. */
  async requestTestimonial(requestId: number, body: TestimonialBody): Promise<void> {
    await this.api.post(`${testimonialsPath}/${requestId}/request`, {
      portal: this.connectionsPortal, body, isWrite: true,
    });
  }

  /** @wire STATIC Responds to a pending request from the testimonials portal. */
  fulfillTestimonialRequest(
    connectionUser: number,
    body: TestimonialBody,
  ): Promise<ApiEnvelope<TestimonialMutationResponse>> {
    return this.api.post(`${testimonialsV1}/${connectionUser}/give`, {
      schema: testimonialMutationSchema,
      portal: this.portal, body: { recommendationBody: body.recommendationBody.trim() }, isWrite: true,
    });
  }

  /** @wire STATIC */
  dismissTestimonialRequest(
    connectionUser: number,
    action: 'reject' | 'ignore',
  ): Promise<ApiEnvelope<TestimonialMutationResponse>> {
    return this.api.post(`${testimonialsV1}/${connectionUser}/${action}`, {
      schema: testimonialMutationSchema,
      portal: this.portal, body: {}, isWrite: true,
    });
  }

  /** @wire STATIC Approving uses the endpoint that displays a received testimonial. */
  approveTestimonial(connectionUser: number | string): Promise<ApiEnvelope<TestimonialMutationResponse>> {
    return this.setTestimonialDisplay(connectionUser, true);
  }

  /** @wire STATIC */
  setTestimonialDisplay(connectionUser: number | string, display: boolean): Promise<ApiEnvelope<TestimonialMutationResponse>> {
    return this.api.post<ApiEnvelope<TestimonialMutationResponse>>(`${testimonialsV1}/received/display`, {
      schema: testimonialMutationSchema,
      portal: this.portal,
      body: { connectionUser: String(connectionUser), hideTestimonialDisplay: display ? 'false' : 'true' },
      isWrite: true,
    });
  }

  /** @wire STATIC */
  deleteTestimonial(id: number): Promise<ApiEnvelope<TestimonialMutationResponse>> {
    return this.api.post<ApiEnvelope<TestimonialMutationResponse>>(`${testimonialsV1}/received/${id}/delete`, {
      schema: testimonialMutationSchema,
      portal: this.portal, body: {}, isWrite: true,
    });
  }

  /** @wire LIVE */
  getTranslations(locale: string): Promise<ApiEnvelope<SocialTranslationsResponse>> {
    return this.api.get<ApiEnvelope<SocialTranslationsResponse>>(socialTranslations, {
      schema: translationsSchema,
      portal: this.portal, query: { locale },
    });
  }
}

export interface SocialPortalOverrides {
  groups?: BniPortal;
  connections?: BniPortal;
  testimonials?: BniPortal;
}

export class SocialModule {
  readonly groups: GroupsApi;
  readonly connections: ConnectionsApi;
  readonly testimonials: TestimonialsApi;

  constructor(api: ApiTransport, portals: SocialPortalOverrides = {}) {
    this.groups = new GroupsApi(api, portals.groups);
    this.connections = new ConnectionsApi(api, portals.connections);
    this.testimonials = new TestimonialsApi(api, portals.testimonials, portals.connections);
  }
}
