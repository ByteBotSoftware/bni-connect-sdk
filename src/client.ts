import { ApiTransport } from './core/api-transport.js';
import { AuthManager } from './core/auth.js';
import { resolveConfig } from './core/config.js';
import type { BniClientOptions, BniPortal } from './core/config.js';
import { LegacyTransport } from './core/legacy-transport.js';
import { DashboardModule } from './modules/dashboard.js';
import { LegacyModule } from './modules/legacy.js';
import { MembersModule } from './modules/members.js';
import { PublicModule } from './modules/public.js';
import { ReportsModule } from './modules/reports.js';
import { SearchModule } from './modules/search.js';
import { SlipsModule } from './modules/slips.js';
import { SocialModule } from './modules/social.js';
import { VisitorsModule } from './modules/visitors.js';

export class BniConnectClient {
  readonly auth: AuthManager;
  readonly api: ApiTransport;
  readonly legacyTransport: LegacyTransport;
  readonly dashboard: DashboardModule;
  readonly members: MembersModule;
  readonly slips: SlipsModule;
  readonly search: SearchModule;
  readonly visitors: VisitorsModule;
  readonly social: SocialModule;
  readonly legacy: LegacyModule;
  readonly reports: ReportsModule;
  readonly public: PublicModule;

  constructor(options: BniClientOptions = {}) {
    const { fetch, timeoutMs, strictValidation } = resolveConfig(options);
    this.auth = new AuthManager(options);
    this.api = new ApiTransport(options, this.auth);
    this.legacyTransport = new LegacyTransport({ ...options, cookieJar: this.auth.cookieJar });
    this.dashboard = new DashboardModule(this.api, this.legacyTransport);
    this.members = new MembersModule(this.api);
    this.slips = new SlipsModule(this.api, this.legacyTransport);
    this.search = new SearchModule(this.api);
    this.visitors = new VisitorsModule(this.api);
    this.social = new SocialModule(this.api);
    this.legacy = new LegacyModule(this.legacyTransport);
    this.reports = new ReportsModule(this.legacyTransport, strictValidation);
    this.public = new PublicModule({ fetch, timeoutMs, strictValidation });
  }

  isAuthenticated(portal?: BniPortal): Promise<boolean> {
    return this.auth.isAuthenticated(portal);
  }

  logout(): Promise<void> {
    return this.auth.logout();
  }
}
