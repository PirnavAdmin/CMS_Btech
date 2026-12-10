# B.Tech CMS — Full Option A (Database-per-Tenant) Implementation Guide

## Architecture Summary

- **Master Catalog Database:** `cms_btech_master`
  - Stores platform-level metadata: `organizations`, `colleges`, `tenants`, `super_admins`, `user_tenant_directory`, `organization_subscriptions`, `subscription_payments`, `organization_user_seats`, `demo_requests`, `master_refresh_tokens`, `master_login_audits`, `tenant_provisioning_jobs`, `tenant_schema_history`, and `tenant_migration_history`.
- **Per-College Tenant Databases:** `cms_btech_college_{CollegeId}`
  - Stores all operational college data (`216` tables + `443` stored procedures), with multiple campuses sharing the same college database via `campus_id`.
- **Connection Routing:**
  - `IMasterConnectionFactory` / `MasterConnectionFactory`: connects strictly to `cms_btech_master`.
  - `ITenantConnectionFactory` / `TenantConnectionFactory`: connects strictly to the resolved tenant DB with `MaximumPoolSize` pooling and **zero silent fallback** to `DefaultConnection`.
  - `TenantResolutionMiddleware`: resolves `ITenantContext` from JWT `collegeId` claim (non-SuperAdmin) or `X-College-Id` / `collegeId` (SuperAdmin), blocking cross-college tampering with `403 Forbidden` and rejecting suspended/unprovisioned tenants.
  - `ApplicationDbContext` and `AppDbContext` resolve connection strings dynamically per scope via `ITenantConnectionFactory.GetMasterOrTenantConnectionString()`.
- **Authentication & Seat Enforcement:**
  - `AuthService` routes `SUPER_ADMIN` logins against `cms_btech_master.super_admins` (`master_refresh_tokens`) and college users via `cms_btech_master.user_tenant_directory` into `cms_btech_college_{CollegeId}`.
  - `SuperAdminCollegeService.CreateCollegeAsync` automatically provisions `cms_btech_college_{CollegeId}` from `Database/Templates/cms_btech_clean_template.sql` and registers the College Admin in `user_tenant_directory`.
  - `SubscriptionSeatService` enforces `organization_subscriptions.maximum_users` across all colleges in an organization via `organization_user_seats`.
- **File Storage Isolation:**
  - `ProfilePhotoController` partitions uploaded profile photos under `wwwroot/uploads/profile-photos/college_{CollegeId}/`.

## CLI Commands

Run from `CMS_Btech/Backend`:

```powershell
# 1. Initialize cms_btech_master and sync organizations, colleges, subscriptions, and super_admins from cms_btech
dotnet run --no-build -- --initialize-master

# 2. Inspect current multi-tenancy catalog counts
dotnet run --no-build -- --inspect-tenancy

# 3. Provision a new clean college database (216 tables + 443 SPs + system seeds)
dotnet run --no-build -- --provision-tenant --college-id=23 --college-name="New Engineering College"

# 4. Dry-run migration from shared cms_btech into per-college DBs (non-destructive)
dotnet run --no-build -- --migrate-shared-to-tenants --all --dry-run

# 5. Migrate one college or all colleges from shared cms_btech
dotnet run --no-build -- --migrate-shared-to-tenants --college-id=1
dotnet run --no-build -- --migrate-shared-to-tenants --all

# 6. Apply SQL schema updates across all active tenant DBs
dotnet run --no-build -- --sync-tenant-schemas --scripts="Database/Migrations"

# 7. Verify SuperAdmin E2E and tenant isolation
dotnet run --no-build -- --verify-superadmin-e2e
dotnet run --no-build -- --verify-tenant-isolation
```

## SuperAdmin API Endpoints

- `GET /api/v1/tenants` — List all registered college tenants and statuses
- `GET /api/v1/tenants/inspect` — Master catalog summary
- `POST /api/v1/tenants/{collegeId}/provision` — Provision/re-provision a tenant database
- `POST /api/v1/tenants/{collegeId}/suspend` — Suspend a tenant (blocks API & JWT access)
- `POST /api/v1/tenants/{collegeId}/activate` — Re-activate a suspended tenant
- `POST /api/v1/tenants/sync-schemas` — Roll out schema scripts to all active tenants
