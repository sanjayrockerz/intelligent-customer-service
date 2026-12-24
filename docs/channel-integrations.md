# Channel integrations

## Shared domain contract

`src/lib/channels/types.ts` defines WEB, EMAIL, and WHATSAPP messages. The normalized envelope carries a trusted organization/connection pair, provider identity, conversation identity, sender, timestamp, subject, and bounded plain text. `normalizeInbound` checks the supplied envelope against the server-resolved connection. Provider payloads stay in connector adapters.

## Local simulator

During `next dev`, the local demo provides a clearly labelled inbox simulator at `/workspace/channels`. It creates or appends a real in-process ResolveOS ticket using the Phase 2 classifier, priority and SLA logic, knowledge retrieval, and least-utilized skilled-agent routing. Deduplication uses connection ID plus provider message ID. It does not claim an external message was received or delivered. Process restart resets this state.

## Email: Resend

The adapter uses the Resend REST API and verifies webhook requests against the raw body plus `svix-id`, `svix-timestamp`, and `svix-signature`. Resend inbound event metadata can require a follow-up read to obtain message body content; this adapter rejects an event that does not include plain text rather than creating an empty ticket. Attachments are ignored and never interpreted as text. Resend send calls use the outbox job ID as `Idempotency-Key`.

Configure server-only `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, `EMAIL_WEBHOOK_SECRET`, and `EMAIL_FROM_ADDRESS`. The current inbound route also needs a durable registered `EMAIL_ORGANIZATION_ID` and `EMAIL_CHANNEL_CONNECTION_ID`; the in-memory demo registry is not a live multi-tenant webhook registry. Without a connection, the route returns 503.

Register `POST /api/channels/email/inbound` for `email.received`. Use a Resend webhook secret. See [Resend webhook verification](https://resend.com/changelog/managing-webhooks-via-api), [inbound email](https://resend.com/blog/inbound-emails), and [idempotency keys](https://resend.com/changelog/idempotency-keys).

## WhatsApp: Business Cloud API

The adapter validates webhook signatures using HMAC-SHA256 over the raw body and `X-Hub-Signature-256`, verifies the GET challenge with `WHATSAPP_VERIFY_TOKEN`, normalizes text messages, and rejects unsupported types. Delivery status webhook events are not yet persisted by this local implementation.

Configure `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, and `WHATSAPP_APP_SECRET` on the server. Inbound routing needs a durable registered channel connection; the environment mapping is a temporary single-deployment bridge, not a tenant registry. The Graph API version defaults to `v27.0` and can be pinned using `WHATSAPP_GRAPH_API_VERSION`.

Free-form replies are blocked after the 24-hour service window unless an approved template name is configured. The template adapter currently sends a no-parameter template; templates requiring variables need a future typed template mapping. WhatsApp send does not provide an idempotency key equivalent in this adapter, so an ambiguous network timeout cannot guarantee exactly-once delivery. Do not blindly retry such a job.

See Meta’s [WhatsApp Business Platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview), [webhook signature guidance](https://developers.facebook.com/docs/graph-api/webhooks/getting-started), [approved message templates](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/), [Graph API versions](https://developers.facebook.com/docs/graph-api/changelog/versions), and [versioning policy](https://developers.facebook.com/docs/graph-api/guides/versioning/).

## Outbound delivery

Reply approval and outbox creation happen in one synchronous local operation. A manual “Run delivery adapter” action processes one local job. Not-configured providers produce `SIMULATED_DELIVERED`; configured providers produce `SENT` only after a successful provider response. Temporary failures use bounded exponential backoff, up to five attempts. Permanent errors stay failed. In-memory processing has no cross-instance lease or durable transaction; use the Supabase outbox and a scheduler/worker before production delivery.

No scheduler is configured. The route `/api/internal/jobs/sla-evaluate` is available only through a signed local demo owner session in development.
