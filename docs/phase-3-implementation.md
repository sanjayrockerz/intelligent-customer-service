# ResolveOS Phase 3 implementation plan

## Repository baseline

- Verified commit: `f5ae395` (`Implement Phase 2 ticket intelligence`).
- Branch: `main`; working tree was clean at inspection.
- Runtime: Next.js 16.5.3 App Router, TypeScript, npm.
- Persistence: Supabase PostgreSQL only. No local database or hosted credentials are configured.
- Existing business logic: deterministic classification, priority/SLA defaults, knowledge retrieval, authenticated Supabase ticket access, staff-reviewed drafts, and view-time SLA indicators.
- Existing auth: Supabase session plus profile roles; tenant membership does not exist yet.

## Implementation order

1. Add organization and membership domain types, tenant-scoped repository contracts, and a staged Supabase migration. Keep legacy ownership nullable until an explicit backfill maps every existing row; document that application tenant enforcement becomes active only after that mapping.
2. Add normalized WEB, EMAIL, and WHATSAPP message contracts, provider interfaces, explicit local simulators, and provider-specific verification boundaries. Resolve tenant from registered server-side connections, not webhook payloads.
3. Add a bounded, separate workflow state machine that reuses Phase 2 classification, prioritization, retrieval, and routing logic. Preserve mandatory staff approval.
4. Add durable outbox and idempotent SLA job schema plus bounded job services. Local adapters are process-memory-only and must display that limitation. Do not imply a scheduler is active.
5. Add interpretable daily volume forecast logic using actual records supplied to the service, with insufficient-history behavior and chronological MAE evaluation.
6. Add role-aware Channels, Automation, Forecasts, and Settings surfaces and structured redacted telemetry/health endpoints.
7. Document provider setup and current limitations, run the repository build, inspect the final diff, and commit only Phase 3 files.

## External provider choices

- Email: Resend, behind an `EmailConnector` interface. Live calls remain disabled without server credentials.
- WhatsApp: official WhatsApp Business Cloud API, behind a `WhatsAppConnector` interface. Signature and webhook behavior will follow current official documentation.

## Explicit boundaries

- No Supabase project, migration, provider, or scheduler will be contacted from this local implementation.
- Simulated delivery is labelled simulation and never reported as provider delivery.
- In-memory demo state resets on process restart and is not production persistence.
- RLS, migration behavior against existing hosted rows, webhook signatures, and real delivery require later integration verification.

## Implemented locally

- Added organization/member types and an organization-filtered in-memory ticket repository.
- Added simulated EMAIL, WHATSAPP, and WEB intake through the same Phase 2 category, priority, retrieval, SLA-default, and skill/capacity routing logic. Connection/message keys deduplicate inbound events; active conversations append in timestamp order.
- Added Resend and WhatsApp Cloud adapter contracts, raw-body signature verification, text-only normalization, server-only configuration, Resend send idempotency, WhatsApp service-window/template restrictions, and sanitized provider error classes.
- Added staff-approved outbox creation, manual dispatch, bounded retry state, and explicit simulated-delivery status. Supabase migration includes lease-based `SKIP LOCKED` claims and transactional approve/finish RPCs for later durable execution.
- Added bounded workflow stages, manual idempotent SLA evaluation, moving-average/day-of-week forecasts with chronological MAE, organization-aware local analytics, channels/automation/forecast/settings pages, and redacted structured logs/liveness.
- Added fictional Northstar Retail and Harbor Software demo data and reset. Demo endpoints are available only outside production and use an HTTP-only signed organization cookie.

## Remaining integration gates

- The new local demo and its in-memory adapter are not production persistence. Restarting the process loses tickets, workflow checkpoints, outbox jobs, and evaluation keys.
- The tenant migration is staged; existing organization IDs are nullable. A human-reviewed legacy backfill plus replacement of existing ticket, message, event and SECURITY DEFINER policies/functions is still required before any hosted multi-tenant use.
- Existing authenticated Phase 1/2 UI and APIs have not yet been migrated to select and enforce organization membership.
- Provider webhook registration, live Resend/WhatsApp delivery/status webhooks, durable worker execution, Vercel scheduling, and real provider behavior remain unverified.
- Settings are currently read-only in the demo. Organization membership invitations and policy editing require the durable tenant repository.
