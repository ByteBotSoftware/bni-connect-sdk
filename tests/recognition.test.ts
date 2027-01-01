import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { BniSchemaValidationError, createRecognitionAdapter } from '../src/index.js';

const schemas = { member: z.object({ count: z.number() }), birthday: z.object({ day: z.number() }) };
const scope = { ok: true, chapterId: 'test' };
const start = '2028-02-29';

it('routes both reads and applies the caller’s schemas', async () => {
  const read = vi.fn().mockResolvedValueOnce({ ...scope, members: [{ count: 1, extra: true }] })
    .mockResolvedValueOnce({ ...scope, start, birthdays: [] });
  const adapter = createRecognitionAdapter('test', read, schemas);
  expect(await adapter.recognition()).toEqual([{ count: 1 }]);
  expect(await adapter.birthdays(start)).toEqual([]);
  expect(read.mock.calls).toEqual([
    [{ kind: 'recognition', chapterId: 'test' }],
    [{ kind: 'birthdays', chapterId: 'test', start }],
  ]);
});

it('rejects invalid inputs before calling the provider', async () => {
  const read = vi.fn();
  expect(() => createRecognitionAdapter(' ', read, schemas)).toThrow(TypeError);
  await expect(createRecognitionAdapter('test', read, schemas).birthdays('2027-02-29')).rejects.toThrow(TypeError);
  expect(read).not.toHaveBeenCalled();
});

it('rejects mismatched scopes, failed responses and malformed rows', async () => {
  const read = vi.fn().mockResolvedValueOnce({ ...scope, chapterId: 'other', members: [] })
    .mockResolvedValueOnce({ ...scope, ok: false, members: [] })
    .mockResolvedValueOnce({ ...scope, start: '2028-03-01', birthdays: [] })
    .mockResolvedValueOnce({ ...scope, start, birthdays: [{ day: false }] });
  const adapter = createRecognitionAdapter('test', read, schemas);
  await expect(adapter.recognition()).rejects.toThrow(BniSchemaValidationError);
  await expect(adapter.recognition()).rejects.toThrow(BniSchemaValidationError);
  await expect(adapter.birthdays(start)).rejects.toThrow(BniSchemaValidationError);
  await expect(adapter.birthdays(start)).rejects.toThrow(BniSchemaValidationError);
});
