# ResolveOS demo walkthrough

## Seven minutes

1. **0:00–0:45** — Start on `/` and switch among the three sample requests. Call out the rule signals and the non-probabilistic “rule confidence” label.
2. **0:45–1:30** — Open `/portal`, create/sign in to a customer account and submit a duplicate charge request.
3. **1:30–2:15** — Show the returned public ticket reference and persisted customer request.
4. **2:15–3:00** — Sign in as an assigned billing agent at `/login`, open the ticket and explain category, P2 reasons, SLA deadlines, assigned teammate and event history.
5. **3:00–4:00** — Send a public reply. Show the conversation and first response timestamp behavior.
6. **4:00–4:45** — Resolve the ticket and show the version-checked lifecycle event.
7. **4:45–5:45** — Open `/workspace` and `/workspace/analytics`; metrics come from stored tickets.
8. **5:45–7:00** — Show `/workspace/agents` to explain skill/capacity placement and supervisor management.

Use a dedicated demo Supabase project, fictional accounts and no real customer data. Run `npm run seed:demo` to create the demo accounts and operational records. The supervisor login is `demo-supervisor@resolveos.test`; agents use `demo-agent-01@resolveos.test` through `demo-agent-08@resolveos.test`; customers use `demo-customer-01@resolveos.test` through `demo-customer-05@resolveos.test`. All seeded accounts use the local `DEMO_ACCOUNT_PASSWORD`. The dashboard deliberately shows zero/empty states when no data exists.
