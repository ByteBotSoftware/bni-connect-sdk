import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { z } from 'zod';
import {
  ApiTransport,
  AuthManager,
  BniError,
  BniSchemaValidationError,
  LegacyTransport,
  MemoryTokenStore,
  nonEmptyString,
  nullableString,
  strictNumericString,
  strictReportCurrency,
  strictReportInt,
  validateWithSchema,
} from '../../src/index.js';

describe('validateWithSchema', () => {
  it('returns the typed, parsed output', () => {
    const schema = z.object({ content: z.object({ count: strictReportInt, name: nonEmptyString }) });
    const output = validateWithSchema(schema, { content: { count: '1,234', name: 'Fixture' } }, '/fixture');
    expectTypeOf(output).toEqualTypeOf<{ content: { count: number; name: string } }>();
    expect(output).toEqual({ content: { count: 1234, name: 'Fixture' } });
  });

  it('reports missing and wrong-type fields without leaking PII', () => {
    const schema = z.object({ content: z.array(z.object({ count: z.number(), id: z.string() }).strict()) });
    const data = {
      content: [{ count: 'fixture-person@example.test', 'private-key@example.test': 'private value' }],
    };
    const endpoint = 'https://fixture.example.test/fixture?search=private-query';

    expect(() => validateWithSchema(schema, data, endpoint)).toThrowError(expect.objectContaining({
      name: 'BniSchemaValidationError',
      endpoint: '/fixture',
      receivedType: 'object',
      issues: expect.arrayContaining([
        { path: 'content.0.count', code: 'invalid_type', message: 'Expected number, received string' },
        { path: 'content.0.id', code: 'invalid_type', message: 'Expected string, received undefined' },
        { path: 'content.0', code: 'unrecognized_keys', message: 'Unexpected fields' },
      ]),
      message: expect.not.stringMatching(/fixture-person|private-key|private value|private-query/),
    }));
  });

  it('redacts dynamic keys and custom Zod messages', () => {
    const contact = z.string().superRefine((value, ctx) => {
      ctx.addIssue({ code: 'custom', message: `Invalid contact ${value}` });
    });
    const schema = z.object({ contacts: z.record(z.string(), contact) });
    const data = { contacts: { 'fixture-key@example.test': 'fixture-value@example.test' } };
    expect(() => validateWithSchema(schema, data, '/fixture')).toThrowError(expect.objectContaining({
      issues: [{ path: 'contacts.*', code: 'custom', message: 'Value does not match the schema' }],
      message: expect.not.stringMatching(/fixture-key|fixture-value/),
    }));
  });

  it('still parses valid input in lenient mode and falls back to the original data on failure', () => {
    const schema = z.object({ count: strictReportInt });
    const invalid = { count: 'shifted column' };
    expect(validateWithSchema(schema, { count: '42' }, '/fixture', { strict: false })).toEqual({ count: 42 });
    expect(validateWithSchema(schema, invalid, '/fixture', { strict: false })).toBe(invalid);
  });

  it('sanitizes exceptions thrown by transforms and allows the lenient fallback', () => {
    const schema = z.string().transform(value => { throw new Error(`Unexpected ${value}`); });
    const data = 'fixture-person@example.test';
    expect(() => validateWithSchema(schema, data, '/fixture')).toThrowError(expect.objectContaining({
      name: 'BniSchemaValidationError',
      message: expect.not.stringContaining(data),
    }));
    expect(validateWithSchema(schema, data, '/fixture', { strict: false })).toBe(data);
  });
});

describe('validation primitives', () => {
  it('parses clean integers and rejects shifted text, malformed grouping and unsafe integers', () => {
    expect(['0', '12', '1,234', ' -42 '].map(value => strictReportInt.parse(value))).toEqual([0, 12, 1234, -42]);
    for (const value of ['', '12 referrals', 'NaN', '$12', '12.5', '1,23', '1e3', '9007199254740993']) {
      expect(strictReportInt.safeParse(value).success, value).toBe(false);
    }
  });

  it('parses clean currency and rejects shifted text and malformed amounts', () => {
    expect(['$1,234.50', '0', '1234', ' -$42.50 '].map(value => strictReportCurrency.parse(value)))
      .toEqual([1234.5, 0, 1234, -42.5]);
    for (const value of ['', 'Total', '$', 'NaN', '$1,23.50', '1.23.45', '1234 USD', '1e3', '12 345']) {
      expect(strictReportCurrency.safeParse(value).success, value).toBe(false);
    }
  });

  it('validates numeric, non-empty, and nullable strings without coercing them', () => {
    expect(strictNumericString.parse('007')).toBe('007');
    expect(strictNumericString.safeParse('7 members').success).toBe(false);
    expect(nonEmptyString.parse(' Fixture ')).toBe(' Fixture ');
    expect(nonEmptyString.safeParse(' ').success).toBe(false);
    expect(nullableString.parse(null)).toBeNull();
    expect(nullableString.safeParse(undefined).success).toBe(false);
  });
});

describe('transport validation', () => {
  const schema = z.object({ count: strictReportInt });

  it('sends native FormData with a fetch-generated multipart boundary and validates the response', async () => {
    const form = new FormData();
    form.set('fixture', 'upload');
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      expect(init?.body).toBe(form);
      expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
      const request = new Request(input, init);
      expect(request.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=.+/);
      expect((await request.formData()).get('fixture')).toBe('upload');
      return Response.json({ count: '1,234' });
    });
    const api = new ApiTransport({ fetch, allowWrites: true });
    const response = api.post('/fixture', {
      body: form, headers: { 'Content-Type': 'application/json' }, schema, excludeAuth: true,
    });
    expectTypeOf(response).toEqualTypeOf<Promise<{ count: number }>>();
    await expect(response).resolves.toEqual({ count: 1234 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('enforces schemas by default and supports the explicit opt-out on both transports', async () => {
    const payload = { count: 'shifted column' };
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(payload));
    const api = new ApiTransport({ fetch });
    const legacy = new LegacyTransport({ fetch });
    await expect(api.get('/fixture', { schema, excludeAuth: true })).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(legacy.getJson('/fixture', { schema })).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(new ApiTransport({ fetch, strictValidation: false }).get('/fixture', { schema, excludeAuth: true }))
      .resolves.toEqual(payload);
    await expect(new LegacyTransport({ fetch, strictValidation: false }).getJson('/fixture', { schema }))
      .resolves.toEqual(payload);
  });

  it('validates legacy form JSON and reports unexpected HTML without exposing its content', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ count: '12' }))
      .mockResolvedValueOnce(new Response('<p>fixture-person@example.test</p>'));
    const legacy = new LegacyTransport({ fetch });
    await expect(legacy.postFormJson('/fixture', {}, { isWrite: false, schema })).resolves.toEqual({ count: 12 });
    await expect(legacy.getJson('/fixture', { schema: z.string() })).rejects.toMatchObject({
      name: 'BniSchemaValidationError',
      endpoint: '/fixture',
      receivedType: 'text',
      message: expect.not.stringContaining('fixture-person'),
    });
  });
});

describe('auth schema validation', () => {
  const clientCredentials = { identity: { clientId: 'fixture-client', clientSecret: 'fixture-secret' } };
  const login = { username: 'fixture-user', password: 'fixture-password', bridgeLegacySession: false };

  it.each([
    ['/auth-api/authenticate', (auth: AuthManager) => auth.loginWithPassword(login)],
    ['/auth-api/authenticate-token', (auth: AuthManager) => auth.authenticateWithMasterToken('fixture-master')],
    ['/auth-api/refresh-token', (auth: AuthManager) => auth.refresh()],
  ] as const)('reports malformed success responses from %s', async (endpoint, run) => {
    const tokenStore = new MemoryTokenStore();
    if (endpoint.endsWith('refresh-token')) {
      await tokenStore.set({
        accessToken: 'fixture-previous-access',
        refreshToken: 'fixture-previous-refresh',
        expiresIn: 3600,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
    }
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({
      content: { access_token: 'fixture-private-token', refresh_token: '', expires_in: 0 },
    }));
    const request = run(new AuthManager({ clientCredentials, fetch, tokenStore }));
    await expect(request).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(request).rejects.toBeInstanceOf(BniError);
    await expect(request).rejects.toMatchObject({
      endpoint,
      issues: expect.arrayContaining([
        expect.objectContaining({ path: 'content.refresh_token' }),
        expect.objectContaining({ path: 'content.expires_in' }),
      ]),
      message: expect.not.stringContaining('fixture-private-token'),
    });
    expect(await tokenStore.get()).toBeUndefined();
  });

  it('keeps legacy session parsing when strict validation is disabled', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({
      content: { access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 0 },
    }));
    const auth = new AuthManager({ clientCredentials, fetch, strictValidation: false });
    await expect(auth.loginWithPassword(login)).resolves.toMatchObject({ expiresIn: 0 });
  });
});
