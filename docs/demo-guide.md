# ResolveOS Phase 3 local demo

## Start

1. Use Node 20.9+ and npm.
2. Copy `.env.example` to `.env.local` if desired. Leave all provider and Supabase values blank for a fully local demonstration.
3. Run `npm install` and `npm run dev`.
4. Open `/workspace/channels` and select Northstar Retail or Harbor Software. The local demo uses process memory and resets after a server restart.

## Seven-minute walkthrough

1. **0:00–0:45** — Open `/` and switch between the three fictional local scenarios. Show channel, rule category, reasons, signals, priority, and response target.
2. **0:45–1:30** — Open `/workspace/channels`, select Northstar Retail, and simulate a duplicate payment over email. The application creates a ticket with classification, priority, evidence, routing, and workflow stages.
3. **1:30–2:15** — Re-submit the same provider message ID through the API to demonstrate inbound deduplication, or send a new message from the same sender to demonstrate conversation threading.
4. **2:15–3:00** — Review the ticket reference, assigned agent, SLA, and knowledge evidence. Open `/workspace/automation` to view each workflow outcome.
5. **3:00–4:00** — Type a support response, explicitly approve it, and inspect the PENDING outbox entry. Run the adapter. With credentials blank it reports `SIMULATED_DELIVERED`, never provider-delivered.
6. **4:00–4:45** — Open `/workspace/automation` and click “Evaluate SLA now.” Run it a second time to show duplicate event suppression.
7. **4:45–5:45** — Open `/workspace/forecasts`; explain synthetic historical points, the day-of-week/moving-average method and chronological MAE.
8. **5:45–7:00** — Switch to Harbor Software and show organization-scoped tickets/agents/workflows. Use “Reset fictional demo data” to restore seeds.

This demo is intentionally not production persistence. No provider credentials are needed, and no actual external message is sent in simulation mode.
