import { z } from 'zod';
import { apiEnvelope } from './members.js';

// Both search routes are inferred from the result fields consumed by the UI.
export const advancedSearchSchema = apiEnvelope(z.looseObject({
  search_results: z.array(z.looseObject({
    first_name: z.string(),
    last_name: z.string(),
    chapter_name: z.string(),
    company_name: z.string(),
    category: z.string(),
    city: z.string(),
    profile_image_id: z.string(),
    user_id: z.number(),
    connected: z.boolean(),
    speciality: z.string(),
    requested_speciality: z.string(),
  })),
  total_results: z.number(),
  total_pages: z.number(),
}));

export const crossChapterSearchSchema = apiEnvelope(z.looseObject({
  results: z.array(z.looseObject({
    idUser: z.number(),
    firstName: z.string(),
    lastName: z.string(),
  })),
}));
