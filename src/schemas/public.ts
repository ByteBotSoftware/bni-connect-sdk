import { z } from 'zod';

const numberOrString = z.union([z.number(), z.string()]);
const publicChapterPin = z.looseObject({
  id_chapter: z.string(),
  chapter_name: z.string(),
  address: z.string(),
  latitude: numberOrString,
  longitude: numberOrString,
  meetingType: z.enum(['PERM_ONLINE', 'TEMP_ONLINE', 'TEMP_HYBRID', 'IN_PERSON', 'PERM_HYBRID']),
  membercount: numberOrString,
  meetingTime: z.string(),
  meetingTimeRaw: z.string().optional(),
  g_lat: z.string().optional(),
  g_long: z.string().optional(),
});

export const publicChapterSearchSchema = z.looseObject({
  status: z.number(),
  message: z.array(publicChapterPin),
});

export const publicInvitationSchema = z.looseObject({
  status: z.string(),
  ics_id: z.string(),
});

export const publicVisitorEventSchema = z.looseObject({
  success: z.boolean(),
  data: z.looseObject({
    content: z.looseObject({
      event: z.looseObject({ title: z.string() }),
      links: z.looseObject({ url_office365: z.string(), url_google: z.string() }),
    }),
  }),
});

// The finder falls back to its default country when no country code is supplied.
export const publicCountryLookupSchema = z.looseObject({ country_code: z.string().optional() });
