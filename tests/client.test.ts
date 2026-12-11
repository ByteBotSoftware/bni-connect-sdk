import { describe, expect, it, vi } from 'vitest';
import {
  ApiTransport, AuthManager, BniConnectClient, BniSchemaValidationError, BniWriteNotAllowedError,
  CookieJar, DashboardModule, LegacyModule, LegacyTransport, MembersModule, MemoryTokenStore,
  PublicModule, ReportsModule, SearchModule, SlipsModule, SocialModule, VisitorsModule,
} from '../src/index.js';

describe('BniConnectClient', () => {
  it('constructs every namespace and shares auth and cookies across the transports', async () => {
    const client = new BniConnectClient();

    expect(client).toMatchObject({
      auth: expect.any(AuthManager),
      api: expect.any(ApiTransport),
      legacyTransport: expect.any(LegacyTransport),
      dashboard: expect.any(DashboardModule),
      members: expect.any(MembersModule),
      slips: expect.any(SlipsModule),
      search: expect.any(SearchModule),
      visitors: expect.any(VisitorsModule),
      social: expect.any(SocialModule),
      legacy: expect.any(LegacyModule),
      reports: expect.any(ReportsModule),
      public: expect.any(PublicModule),
    });
    expect(client.api.auth).toBe(client.auth);
    expect(client.auth.cookieJar).toBeInstanceOf(CookieJar);
    expect(client.legacyTransport.cookieJar).toBe(client.auth.cookieJar);
    await expect(client.isAuthenticated()).resolves.toBe(false);
  });

  it('blocks writes on both transports before dispatch by default', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = new BniConnectClient({ fetch });

    await expect(client.api.post('/fixture')).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(client.api.put('/fixture')).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(client.api.delete('/fixture')).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(client.legacyTransport.postFormJson('/fixture', {})).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    await expect(client.legacyTransport.postFormHtml('/fixture', {})).rejects.toBeInstanceOf(BniWriteNotAllowedError);
    expect(fetch).not.toHaveBeenCalled();
  });

  const driftedJson = { content: { fixture: true } };
  const reportWrapper = '<iframe src="/web/secure/secureWebReport?crypt=fixture-report"></iframe>';
  const driftedHtml = '<table id="report_main"><tr><th>Fixture column</th></tr></table>';
  const reportParams = { chapterId: 1, startDate: '01/01/2099', endDate: '01/31/2099' };
  const point = { lat: 0, lng: 0 };

  function driftFixture() {
    return vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json(driftedJson))
      .mockResolvedValueOnce(Response.json(driftedJson))
      .mockResolvedValueOnce(Response.json(driftedJson))
      .mockResolvedValueOnce(new Response(reportWrapper))
      .mockResolvedValueOnce(new Response(driftedHtml));
  }

  it('validates API, legacy, public and typed report responses by default', async () => {
    const fetch = driftFixture();
    const client = new BniConnectClient({ fetch });

    await expect(client.visitors.getDisallowedDates(1)).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(client.legacy.getLocale()).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(client.public.searchChapters(point)).rejects.toBeInstanceOf(BniSchemaValidationError);
    await expect(client.reports.getAbsenceReport(reportParams)).rejects.toMatchObject({
      name: 'BniSchemaValidationError', issues: expect.arrayContaining([expect.objectContaining({ path: 'table.headers' })]),
    });
    expect(String(fetch.mock.calls[2]?.[0])).toBe('https://www.bni.com/wp-admin/admin-ajax.php');
  });

  it('propagates lenient validation to the API, legacy, public and report modules', async () => {
    const client = new BniConnectClient({ fetch: driftFixture(), strictValidation: false });

    await expect(client.visitors.getDisallowedDates(1)).resolves.toEqual(driftedJson);
    await expect(client.legacy.getLocale()).resolves.toEqual(driftedJson);
    await expect(client.public.searchChapters(point)).resolves.toEqual(driftedJson);
    await expect(client.reports.getAbsenceReport(reportParams)).resolves.toMatchObject({ rows: [] });
  });

  it('checks stored portal sessions and logs out of auth and the shared legacy session', async () => {
    const tokenStore = new MemoryTokenStore();
    const webBaseUrl = 'https://web.example.test';
    const cookieJar = new CookieJar(webBaseUrl);
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => new Response(null));
    const client = new BniConnectClient({ tokenStore, cookieJar, webBaseUrl, fetch });
    await tokenStore.set({
      accessToken: 'fixture-access', refreshToken: 'fixture-refresh',
      expiresIn: 7_200, expiresAt: '2099-01-01T00:00:00Z',
    }, 'visitor');
    cookieJar.setCookie('JSESSIONID', 'fixture-legacy-session');

    expect(client.legacyTransport.cookieJar).toBe(cookieJar);
    await expect(client.isAuthenticated()).resolves.toBe(false);
    await expect(client.isAuthenticated('visitor')).resolves.toBe(true);
    expect(fetch).not.toHaveBeenCalled();

    await expect(client.logout()).resolves.toBeUndefined();
    await expect(client.isAuthenticated('visitor')).resolves.toBe(false);
    expect(cookieJar.getCookieHeader(`${webBaseUrl}/web/secure/home`)).toBe('');
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      `${webBaseUrl}/web/logout`, `${webBaseUrl}/web/j_spring_security_logout`,
    ]);
    for (const [, init] of fetch.mock.calls) {
      expect(new Headers(init?.headers).get('Cookie')).toBe('JSESSIONID=fixture-legacy-session');
    }
  });
});
