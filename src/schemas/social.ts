import { z } from 'zod';
import { nullableString } from '../core/validation.js';
import { apiEnvelope } from './members.js';

const groupDataItem = z.looseObject({ id: z.number().optional(), name: z.string().optional() });
export const groupTypesSchema = apiEnvelope(z.array(groupDataItem));
export const groupAccessTypesSchema = apiEnvelope(z.looseObject({ access_types: z.array(groupDataItem) }));
export const groupLanguagesSchema = apiEnvelope(z.looseObject({ languages: z.array(groupDataItem) }));
export const remainingGroupsSchema = apiEnvelope(z.looseObject({ remaining_allowed_groups: z.number() }));

const groupSummary = z.looseObject({
  id: z.number(),
  name: z.string(),
  description: z.string(),
  language: z.string(),
  group_type_id: z.number(),
  group_type: z.string(),
  access_type: z.string(),
  formatted_group_start_date: z.string(),
  group_start_date: z.string(),
  owner_id: z.number(),
  owner_photo: z.string(),
  owner_name: z.string(),
  total_topics: z.number(),
  total_comments: z.number(),
  total_participants: z.number(),
  resources: z.number(),
  last_comment_id: z.number(),
  last_comment_name: z.string(),
  last_comment_date: z.string(),
  formatted_last_post_date: z.string(),
  comments_in_last_n_days: z.null(),
  is_owner: z.boolean(),
  is_participant: z.boolean(),
  is_moderator: z.boolean(),
  can_display_group: z.boolean(),
});
const groupList = z.looseObject({ groups: z.array(groupSummary), total_records: z.number() });
export const groupListSchema = apiEnvelope(groupList);

// The live user-groups list was empty, so only its collection shape is known.
export const userGroupsSchema = apiEnvelope(groupList.extend({ groups: z.array(z.unknown()) }));

export const createGroupSchema = apiEnvelope(z.looseObject({ group_id: z.number(), token: z.string().optional() }));
export const groupTokenSchema = apiEnvelope(z.looseObject({ token: z.string() }));
export const groupDetailsSchema = apiEnvelope(z.looseObject({
  group: z.looseObject({ id: z.number(), name: z.string() }),
}));

export const groupParticipantsSchema = apiEnvelope(z.looseObject({
  group_participants: z.array(z.looseObject({ profile_id: z.number(), display_name: z.string() })),
  group_name: z.string(),
  total_records: z.number(),
}));

export const groupUserDataSchema = apiEnvelope(z.looseObject({
  display: z.boolean(),
  is_owner: z.boolean(),
  is_owner_appointed: z.boolean(),
}));

export const groupTopicsSchema = apiEnvelope(z.looseObject({
  topics: z.array(z.looseObject({
    topic_id: z.number(),
    topic_name: z.string(),
    posted_by: z.string(),
    profile_id: z.number(),
    profile_photo: nullableString.optional(),
    posted_on: z.string(),
    total_comments: z.number(),
    is_edit: z.boolean(),
    is_delete: z.boolean(),
  })),
  total_records: z.number(),
}));

export const groupTopicSchema = apiEnvelope(z.looseObject({
  topic_name: z.string(),
  topic_description: z.string(),
  profile_photo: nullableString.optional(),
}));
export const groupCommentsSchema = apiEnvelope(z.looseObject({
  comments: z.array(z.looseObject({
    comment_id: z.number().optional(),
    comment_description: z.string().optional(),
  })),
  total_comments: z.number(),
}));

const connection = z.looseObject({
  name: z.string(),
  connectionUser: z.number(),
  profileImage: z.string(),
  profession: z.string(),
  secondaryCategory: z.string(),
  chapterName: z.string(),
  phoneNumber: z.string(),
  address: z.string(),
  requestSentDate: z.null(),
  requestMessage: z.null(),
  chapterId: z.number(),
  requiredSpeciality: z.string(),
  sameChapterMember: z.boolean(),
});
export const connectionsSchema = apiEnvelope(z.array(connection));

const pageSort = z.looseObject({ sorted: z.boolean(), unsorted: z.boolean(), empty: z.boolean() });
function socialPage<T extends z.ZodType>(item: T) {
  return apiEnvelope(z.looseObject({
    content: z.array(item),
    pageable: z.looseObject({
      sort: pageSort,
      offset: z.number(),
      pageNumber: z.number(),
      pageSize: z.number(),
      paged: z.boolean(),
      unpaged: z.boolean(),
    }),
    totalElements: z.number(),
    totalPages: z.number(),
    last: z.boolean(),
    size: z.number(),
    number: z.number(),
    sort: pageSort,
    numberOfElements: z.number(),
    first: z.boolean(),
    empty: z.boolean(),
  }));
}

export const userConnectionsSchema = socialPage(connection);
export const connectionSearchSchema = apiEnvelope(z.looseObject({
  content: z.array(connection),
  totalElements: z.number(),
  totalPages: z.number(),
}));

export const connectionCountSchema = apiEnvelope(z.looseObject({
  myConnections: z.number(),
  sentRequests: z.number(),
  receivedRequests: z.number(),
}));
export const connectionRequestTemplateSchema = apiEnvelope(z.looseObject({ responseBody: z.string() }));
export const connectionMemberSearchSchema = apiEnvelope(z.array(z.looseObject({})));
export const connectionRequestsSchema = apiEnvelope(z.array(z.looseObject({
  connectionUser: z.number(),
  name: z.string(),
  profileImage: z.string(),
  profession: z.string(),
  secondaryCategory: z.string(),
  requiredSpeciality: z.string(),
  chapterName: z.string(),
})));

export const testimonialCountsSchema = apiEnvelope(z.looseObject({
  testimonialsReceived: z.number(),
  testimonialsGiven: z.number(),
  testimonialsRequests: z.number(),
}));

const testimonialList = z.looseObject({
  content: z.array(z.looseObject({
    fullName: z.string(),
    imageId: z.string(),
    chapterName: z.string(),
    recommendationDate: z.string(),
    recommendationBody: z.string(),
    canDisplayRecommendation: z.boolean(),
    connectionUser: z.number(),
  })),
  totalPages: z.number(),
});
export const testimonialListSchema = apiEnvelope(testimonialList);
export const pendingTestimonialsSchema = apiEnvelope(testimonialList.extend({
  content: z.array(z.looseObject({
    connectionUser: z.number(),
    displayName: z.string(),
    image: nullableString.optional(),
    chapterName: nullableString.optional(),
    companyName: nullableString.optional(),
    requestSentDate: z.string(),
    bodyText: z.string(),
  })),
}));

// No testimonial items were observed in the received-by-user page.
export const userTestimonialsSchema = socialPage(z.unknown());
export const testimonialStatusSchema = apiEnvelope(z.looseObject({}));
export const testimonialRequestTemplateSchema = apiEnvelope(z.looseObject({
  responseMessage: z.string(),
  recommendationBody: z.string(),
}));
export const testimonialMutationSchema = apiEnvelope(z.looseObject({
  responseMessage: z.string(),
  token: z.string().optional(),
}));
