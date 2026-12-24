# ResolveOS architecture

## Request flow

The customer portal requires a Supabase Auth customer account. `POST /api/tickets` validates subject and description, calculates category and priority on the server, then calls `create_ticket_intake`. That Postgres function validates the caller's role, locks eligible skilled agent rows, checks current active workload, inserts the ticket and first customer message, and appends creation/classification/priority/assignment events in one transaction.

The server client uses the request's Supabase session. RLS limits customer reads to their own tickets, agents to assigned tickets, and supervisor access to all tickets. Internal notes are hidden from customers. Role changes are unavailable through the profile update grant. The service role key is used only by server routes that first check supervisor role, or by an isolated seed command.

`add_ticket_message` writes the message and event atomically and records the first public agent response once. `transition_ticket` locks the ticket row, checks its version and role, validates the state transition and writes the new state/timestamp/event atomically.

## Data model

`profiles` maps Supabase Auth identities to customer, agent or supervisor. `agents` and `agent_skills` define routing eligibility and capacity. `tickets` stores classification and SLA fields. `ticket_messages` stores customer/agent messages and private notes. `ticket_events` is append-only and provides a durable operational timeline.

## Authorization notes

- Customer ticket inserts are constrained to their own user and start open/unassigned; normal app intake uses the transactional function.
- Ticket detail, messages and events are protected by RLS. Internal message content and internal-note events are not selected for customers.
- Agents can only access tickets assigned to their agent profile. Status/message writes also check that relationship in database functions.
- Supervisor-only agent invitations verify the authenticated profile role before using the server-side service key.
- A first supervisor must be promoted by a trusted project owner during setup.

## Runtime limits

Dashboard and analytics currently use bounded result sets. They are correct for a hackathon demo dataset but should move to SQL aggregate functions before the ticket volume grows. Ticket intake has a per-account hourly Postgres limit; add IP-based edge throttling before broad launch. RLS and migrations should be exercised against a dedicated test project before production data is used.

## Phase 3 boundaries

Phase 3 adds modular channel contracts, signed webhook adapters, an explicit local simulator, a bounded ticket workflow, forecasting, and manual SLA/outbox actions. Local demo state is process memory and uses a signed development-only organization session. It is isolated from Supabase-authenticated records and disabled whenever `NODE_ENV=production`.

The versioned tenant migration adds nullable organization ownership to legacy data. It deliberately does not guess an owner or claim a finished cutover. Existing authenticated Phase 1/2 routes and SECURITY DEFINER functions still need a reviewed data backfill, active organization claim mechanism, tenant-aware service changes, and policy replacement before multi-tenant production use. The new outbox/workflow tables are prepared for a future durable repository; the local worker is not a scheduler.
