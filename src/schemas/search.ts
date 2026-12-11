import { z } from 'zod';
import { nullableString } from '../core/validation.js';
import { apiEnvelope } from './members.js';

export const advancedSearchSchema = apiEnvelope(z.looseObject({
  search_results: z.array(z.looseObject({
    first_name: z.string(),
    last_name: z.string(),
    chapter_name: z.string(),
    company_name: z.string(),
    category: z.string(),
    city: z.string(),
    profile_image_id: nullableString.optional(),
    user_id: z.number(),
    connected: z.boolean(),
    speciality: z.string(),
    requested_speciality: nullableString.optional(),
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
