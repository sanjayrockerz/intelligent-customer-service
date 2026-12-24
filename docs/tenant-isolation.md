# Tenant isolation and migration plan

## Local demonstration

`Northstar Retail` and `Harbor Software` are fictional in-memory organizations. Organization selection creates a short-lived signed, HTTP-only local demo cookie. Every demo API validates that cookie and scopes tickets, agents, channel connections, workflows, outbox jobs, and SLA events by the selected organization. The demo routes are disabled when `NODE_ENV=production`. Memory state resets on process restart and is not a security boundary for production users.

## Supabase migration stages

1. Apply Phase 1 and Phase 2 migrations as recorded in the README.
2. Apply `202612250001_resolveos_phase3_tenants.sql`. This creates organizations, memberships, tenant-owned Phase 3 tables, indexes, and nullable organization IDs on legacy data. It does not guess which organization owns an existing record.
3. Export and review a mapping of every existing customer/profile, agent, ticket, message, event, and knowledge article to one organization. Resolve tickets with shared/missing ownership explicitly. Backfill organization IDs in a controlled maintenance window and verify no nulls or cross-organization references remain.
4. Before production use, finish an enforcement migration that adds NOT NULL and composite tenant foreign keys, replaces legacy permissive RLS policies, and updates every SECURITY DEFINER RPC to validate the active organization. The Phase 3 bootstrap migration does not claim this final cutover is applied.
5. Add a server-validated active organization claim to Supabase Auth, verify membership on every request, and test RLS using separate test tenants before enabling tenant-aware application repositories.

The bootstrap migration adds `active_organization_id()` using an organization claim that is accepted only when an active membership exists. It adds scoped policies for new resources. Existing Phase 1 policies remain until the explicit enforcement migration, because applying an unreviewed ownership guess or dropping old access prematurely could strand customer data.

## Authorization requirements for cutover

- Organization creation must create its first owner membership atomically.
- Users can belong to multiple organizations; role is membership-specific.
- Organization IDs from webhook bodies or browser payloads are never authoritative.
- Ticket and message reads/writes must scope resource ID and organization ID together.
- Customers retain ownership-only visibility; agents must be assigned or explicitly permitted; supervisors and owners are scoped to their organization.
- Outbox claims, retry, forecasts, audit, and analytics carry the tenant ID in predicates and unique keys.

Do not claim hosted RLS or data migration verification until the cutover migration is applied and tested against a dedicated Supabase project.
