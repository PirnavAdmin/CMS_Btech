# Strict Multi-Tenancy Configuration

## Connection Strings
- **`ConnectionStrings:MasterConnection` (Required):** Points only to the master catalog database (`cms_btech_master`), which stores `tenants`, `colleges`, `organizations`, `organization_subscriptions`, `super_admins`, and `user_tenant_directory`.
- **`ConnectionStrings:DefaultConnection`:** Removed. The backend fails fast at startup if `MasterConnection` is missing or if `MultiTenancy:FallbackToDefaultConnection` is `true`.
- **`ConnectionStrings:MigrationSourceConnection` (CLI only):** Optional connection string used only by the legacy `--migrate-tenants` CLI migration tool.

## Environment Variables (Recommended for Secrets)
Never store database credentials in source control. Configure via environment variables or user secrets:
- `ConnectionStrings__MasterConnection="server=<host>;port=3306;database=cms_btech_master;user=<user>;password=<password>;"`
- `MultiTenancy__Enabled="true"`
- `MultiTenancy__FallbackToDefaultConnection="false"`

## Tenant Resolution Rules
1. `TenantResolutionMiddleware` resolves the target college from the authenticated user's `collegeId` claim (or explicit `X-College-Id` / `collegeId` for `SUPER_ADMIN`).
2. Cross-college access by non-Super-Admin users is rejected with `403 Forbidden` (both in middleware and inside `TenantConnectionFactory.OpenConnectionForCollegeAsync`).
3. Missing or unconfigured tenant databases throw `TenantNotResolvedException` (`400 Bad Request`) and suspended tenants throw `TenantSuspendedException` (`403 Forbidden`), with zero fallback to any default database.
