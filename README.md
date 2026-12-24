# ResolveOS

ResolveOS is an explainable customer support operations workspace. It classifies a new request, scores urgency, routes it against agent skills and capacity, then records messages and lifecycle events in Supabase Postgres.

## Routes

- `/` — product landing page and interactive deterministic classification preview
- `/portal` — customer account sign in, ticket creation and owned request list
- `/portal/tickets/[id]` — customer conversation and public history
- `/login` — staff sign in
- `/workspace` — live operations overview
- `/workspace/tickets` and `/workspace/tickets/[id]` — filtered queue and lifecycle actions
- `/workspace/agents` — team directory; supervisor can invite and manage agents
- `/workspace/channels` — local inbound simulator and channel connection status
- `/workspace/automation` — bounded workflow runs and manual SLA evaluation
- `/workspace/forecasts` — organization-scoped synthetic demo forecasts
- `/workspace/settings` — organization and local demo membership summary
- `/workspace/analytics` — operational metrics and SLA compliance

## Architecture

Next.js App Router and TypeScript render the landing page and authenticated application. Route handlers validate JSON with Zod and use Supabase SSR sessions. The browser only receives the Supabase publishable/anon key. Role checks run on the server and RLS enforces ownership. Security-sensitive writes use Postgres functions for ticket intake, messages, first response and status transitions. Ticket events are append-only. See [docs/architecture.md](docs/architecture.md) and [docs/algorithms.md](docs/algorithms.md).

The provider interface is in `src/lib/intelligence.ts`. The default local provider is deterministic and explainable, so classification, sentiment/urgency signals, and reply draft creation need no model key. A draft is inserted into the agent composer and is only sent after staff review. Knowledge matches expose the article title and matched terms as evidence.

## Local setup

Requirements: Node 20.9 or later and npm. The public landing page and `POST /api/intelligence/preview` work without Supabase or an LLM key. The local Phase 3 demo at `/workspace/channels` runs in-process fictional organizations, inbound messages, workflows, SLA evaluation, approved replies and forecasts. It resets on server restart and is never enabled in production. Persisted Phase 1/2 tickets and live multitenant operations still require the existing Supabase project and the staged tenant migration cutover.

1. `npm install`
2. Copy `.env.example` to `.env.local` (all credentials may remain blank for local simulation).
3. `npm run dev`
4. Open `http://localhost:3000/workspace/channels`, select an organization, and simulate an inbound message.

To use the existing authenticated Phase 1/2 workspace, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for a dedicated project and apply migrations `202612230001_resolveos_phase1.sql`, `202612240001_resolveos_phase2.sql`, then `202612250001_resolveos_phase3_tenants.sql`. The last migration is a staged nullable tenant foundation. It is not the final existing-data backfill or legacy RLS cutover; follow [docs/tenant-isolation.md](docs/tenant-isolation.md) before using multiple organizations with existing data.

The migration creates schema, RLS policies, auth profile creation, transactional intake/routing, message and transition functions. Supabase Auth email/password must be enabled. New signups default to the customer role. To create the first supervisor, change a profile role using the Supabase SQL editor as project owner; regular users cannot change their own roles.

## Environment variables

| Variable | Use | Client visible |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project API URL | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key, protected by RLS | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Agent invitations and demo seed only | **No** |
| `DEMO_ACCOUNT_PASSWORD` | Seed-only password for isolated demo accounts | **No** |
| `RESOLVEOS_DEMO_MODE` | Set `true` to document intent; simulation only runs when `NODE_ENV` is not production | No |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_WEBHOOK_SECRET`, `EMAIL_FROM_ADDRESS` | Optional Resend server configuration | **No** |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | Optional WhatsApp Cloud API server configuration | **No** |

The service role key must only exist in local server environment or Vercel server environment variables. Never prefix it with `NEXT_PUBLIC_`.

## Demo accounts and seed data

The schema is ready for demo seed data. Create accounts through the customer portal, then promote one profile to `supervisor` in the Supabase SQL editor. A supervisor can invite agents from `/workspace/agents`; invited agents receive a Supabase Auth email. The workspace uses only persisted database values and shows empty states when no tickets exist.

For an isolated demo project, set `SUPABASE_SERVICE_ROLE_KEY` and a strong `DEMO_ACCOUNT_PASSWORD` in local server environment, then run `npm run seed:demo`. This idempotently upserts eight agents, five customers, a supervisor, and 50 fictional tickets with messages and events. Every demo login uses the `DEMO_ACCOUNT_PASSWORD` value. The script must never target a production database.`r`n`r`nTo remove only the known demo tickets and their messages/events, set `DEMO_RESET_ALLOWED=true` in the shell for an isolated demo project and run `npm run reset:demo`. Reset does not delete Auth users or agent profiles.

## Checks

- `npm run build` — production build and TypeScript check
- `npm run lint` — ESLint
- Runtime database and authorization checks require a configured Supabase project and test accounts.

## Deploy to Vercel

1. Push this project to the intended GitHub repository.
2. Import that repository in Vercel, framework preset Next.js, root directory `.`.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables for Preview and Production.
4. Add `SUPABASE_SERVICE_ROLE_KEY` only if supervisor invitation tools are needed; it is server-only.
5. Apply the SQL migration to the chosen Supabase project and add the deployed Vercel domain to Supabase Auth URL configuration.
6. Deploy and smoke-test `/`, `/portal`, and `/workspace` with role-specific accounts.

## Known limitations

- Ticket creation has a persistent per-account hourly limit. Add IP-based edge throttling before opening the portal to high-volume public traffic.
- Dashboard/analytics aggregate bounded result sets (up to 5,000 tickets in some views); replace with SQL aggregate RPCs for larger deployments.
- Local Phase 3 seed scenarios and 45 synthetic tickets reset with the development process; they are not durable demo data.
- Phase 3 local organization, workflow, channel and outbox state is in process memory, is lost on restart, and cannot guarantee exactly-once delivery across instances.
- The Phase 3 tenant migration creates membership and tenant tables and scoped policies for new resources, but leaves existing ticket organization IDs nullable pending a reviewed backfill and a separate RLS/SECURITY DEFINER cutover. Do not treat legacy Supabase routes as tenant safe yet.
- No scheduler is configured. SLA evaluation and delivery processing are manual local actions only.
- Live email/WhatsApp connections are optional and not verified here. Their webhook routes require registered channel mappings and credentials; no hosted webhook or delivery has been exercised.
- The default provider is a local rules implementation, not a hosted LLM. Knowledge retrieval is lexical and returns matched terms rather than semantic embeddings. Replace or supplement the provider behind `LanguageModelProvider` when a model service is approved and available.
- Forecasts use synthetic seed history in local mode. They are not customer demand or real accuracy measurements.

Phase 3 module details and walkthroughs: [channel integrations](docs/channel-integrations.md), [tenant isolation](docs/tenant-isolation.md), [workflow orchestration](docs/workflow-orchestration.md), [forecasting](docs/forecasting.md), [observability](docs/observability.md), and [demo guide](docs/demo-guide.md).
