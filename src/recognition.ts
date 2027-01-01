import { z } from 'zod';
import { nonEmptyString, validateWithSchema } from './core/validation.js';

export type RecognitionRequest =
  | { kind: 'recognition'; chapterId: string }
  | { kind: 'birthdays'; chapterId: string; start: string };

/**
 * Read from an external provider, not a BNI Connect endpoint. The caller
 * handles authorization and transport and returns the decoded response.
 * Supply synchronous schemas for the fields your application needs.
 */
export function createRecognitionAdapter<Member, Birthday>(
  chapterId: string,
  read: (request: RecognitionRequest) => Promise<unknown>,
  schemas: { member: z.ZodType<Member>; birthday: z.ZodType<Birthday> },
) {
  if (!nonEmptyString.safeParse(chapterId).success) throw new TypeError('Expected a Chapter ID');
  const scope = { ok: z.literal(true), chapterId: z.literal(chapterId) };
  const roster = z.object({ ...scope, members: z.array(schemas.member) });
  return {
    async recognition(): Promise<Member[]> {
      const body = await read({ kind: 'recognition', chapterId });
      return validateWithSchema(roster, body, 'recognition').members;
    },
    async birthdays(start: string): Promise<Birthday[]> {
      if (!z.iso.date().safeParse(start).success) throw new TypeError('Expected a YYYY-MM-DD start date');
      const window = z.object({ ...scope, start: z.literal(start), birthdays: z.array(schemas.birthday) });
      const body = await read({ kind: 'birthdays', chapterId, start });
      return validateWithSchema(window, body, 'birthdays').birthdays;
    },
  };
}
