import { z } from 'zod';
import { BniSchemaValidationError } from './errors.js';

export const strictNumericString = z.string().regex(/^[+-]?\d+(?:\.\d+)?$/);

export const strictReportInt = z.string().trim()
  .regex(/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)$/)
  .transform(value => Number(value.replaceAll(',', '')))
  .pipe(z.int());

export const strictReportCurrency = z.string().trim()
  .regex(/^[+-]?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/)
  .transform(value => Number(value.replace(/[$,]/g, '')))
  .pipe(z.number());

export const nonEmptyString = z.string().refine(value => value.trim().length > 0);
export const nullableString = z.string().nullable();

function receivedType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number' && !Number.isFinite(value)) return 'non-finite number';
  return typeof value;
}

// Only schema-declared fields and array positions are safe to log. Record and
// catchall keys, and arbitrary paths supplied by refinements, can contain PII.
function safePath(schema: z.core.$ZodType, data: unknown, path: readonly PropertyKey[]): string {
  if (!path.length) return '';
  const [key, ...rest] = path;
  const def = schema._zod.def as z.core.$ZodTypes['_zod']['def'];
  let child: z.core.$ZodType | undefined;
  switch (def.type) {
    case 'object':
      if (typeof key === 'string' && Object.hasOwn(def.shape, key)) child = def.shape[key];
      break;
    case 'array':
    case 'tuple':
      if (typeof key === 'number' && Number.isInteger(key) && key >= 0 && Array.isArray(data) && key < data.length) {
        child = def.type === 'array' ? def.element : def.items[key] ?? def.rest ?? undefined;
      }
      break;
    case 'optional':
    case 'nullable':
    case 'nonoptional':
    case 'default':
    case 'prefault':
    case 'readonly':
    case 'catch':
      return safePath(def.innerType, data, path);
    case 'pipe': {
      const inputPath = safePath(def.in, data, path);
      return inputPath === '*' ? safePath(def.out, data, path) : inputPath;
    }
  }
  if (!child || key === undefined) return '*';
  if (!rest.length) return String(key);
  const nested = typeof data === 'object' && data !== null ? Object.getOwnPropertyDescriptor(data, key)?.value : undefined;
  return `${String(key)}.${safePath(child, nested, rest)}`;
}

const expectedTypes = new Set([
  'array', 'bigint', 'boolean', 'date', 'file', 'function', 'int', 'map', 'nan', 'never',
  'nonoptional', 'null', 'number', 'object', 'record', 'set', 'string', 'symbol',
  'tuple', 'undefined', 'void',
]);

const issueMessages = {
  invalid_element: 'Unexpected collection element',
  invalid_format: 'Invalid format',
  invalid_key: 'Unexpected key',
  invalid_union: 'Value does not match any allowed shape',
  invalid_value: 'Value does not match the schema',
  not_multiple_of: 'Invalid numeric increment',
  too_big: 'Value exceeds the schema limit',
  too_small: 'Value is below the schema minimum',
  unrecognized_keys: 'Unexpected fields',
} as const;

function sanitizeIssue(schema: z.core.$ZodType, data: unknown, issue: z.core.$ZodIssue) {
  const path = safePath(schema, data, issue.path) || '(root)';
  if (issue.code === 'invalid_type') {
    const expected = expectedTypes.has(issue.expected) ? issue.expected : 'schema type';
    return { path, code: issue.code, message: `Expected ${expected}, received ${receivedType(issue.input)}` };
  }
  // Zod messages can contain input values, including messages from refinements.
  if (Object.hasOwn(issueMessages, issue.code)) {
    const code = issue.code as keyof typeof issueMessages;
    return { path, code, message: issueMessages[code] };
  }
  return { path, code: 'custom', message: 'Value does not match the schema' };
}

/** Parse with a schema. Lenient mode returns the original input if parsing fails. */
export function validateWithSchema<T>(
  schema: z.ZodType<T>,
  data: unknown,
  endpoint: string,
  { strict = true }: { strict?: boolean } = {},
): T {
  let result: z.ZodSafeParseResult<T>;
  try {
    result = schema.safeParse(data, { reportInput: strict });
  } catch {
    // User-defined transforms can throw and may include response values in the exception.
    if (!strict) return data as T;
    throw new BniSchemaValidationError(endpoint, [
      { path: '(root)', code: 'custom', message: 'Schema could not parse the response' },
    ], receivedType(data));
  }
  if (result.success) return result.data;
  if (!strict) return data as T;

  throw new BniSchemaValidationError(
    endpoint,
    result.error.issues.map(issue => sanitizeIssue(schema, data, issue)),
    receivedType(data),
  );
}
