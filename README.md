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
- `/workspace/analytics` — operational metrics and SLA compliance

## Architecture

Next.js App Router and TypeScript render the landing page and authenticated application. Route handlers validate JSON with Zod and use Supabase SSR sessions. The browser only receives the Supabase publishable/anon key. Role checks run on the server and RLS enforces ownership. Security-sensitive writes use Postgres functions for ticket intake, messages, first response and status transitions. Ticket events are append-only. See [docs/architecture.md](docs/architecture.md) and [docs/algorithms.md](docs/algorithms.md).

The provider interface is in `src/lib/intelligence.ts`. The default local provider is deterministic and explainable, so classification, sentiment/urgency signals, and reply draft creation need no model key. A draft is inserted into the agent composer and is only sent after staff review. Knowledge matches expose the article title and matched terms as evidence.

## Local setup

Requirements: Node 20.9 or later and npm. The public landing page and `POST /api/intelligence/preview` work without Supabase or an LLM key. Persisted tickets, authenticated work queues, staff drafting against the configured knowledge base, and analytics require the existing Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from a dedicated ResolveOS Supabase project.
3. Apply `supabase/migrations/202612230001_resolveos_phase1.sql` followed by `supabase/migrations/202612240001_resolveos_phase2.sql` with the Supabase CLI (`supabase db push`) or the SQL editor.
4. `npm run dev`
5. Open `http://localhost:3000`.

The migration creates schema, RLS policies, auth profile creation, transactional intake/routing, message and transition functions. Supabase Auth email/password must be enabled. New signups default to the customer role. To create the first supervisor, change a profile role using the Supabase SQL editor as project owner; regular users cannot change their own roles.

## Environment variables

| Variable | Use | Client visible |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project API URL | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key, protected by RLS | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Agent invitations and demo seed only | **No** |
| `DEMO_ACCOUNT_PASSWORD` | Seed-only password for isolated demo accounts | **No** |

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
- No repeatable fictional 40–60 ticket seed script or automated browser integration test is included yet.
- The app requires Supabase to persist tickets; with missing settings, public landing content remains available and data screens explain setup.
- The default provider is a local rules implementation, not a hosted LLM. Knowledge retrieval is lexical and returns matched terms rather than semantic embeddings. Replace or supplement the provider behind `LanguageModelProvider` when a model service is approved and available.
- SLA breach signals are calculated when a workspace view loads; there is no background worker or automatic assignment/escalation action yet.
