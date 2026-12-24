# Observability

`GET /api/health` is a liveness response. It reveals only broad states: process ready, persistence configured/not configured, and scheduler configured/not configured. A configured Supabase URL is not a successful readiness check. It never returns hostnames or secrets.

Production instrumentation should emit structured records containing request ID, trace ID, route, operation, duration, outcome, organization ID, stage, connector, and retry count. Do not log message bodies, email addresses, phone numbers, tokens, raw webhook payloads, or prompts. The current demo records safe workflow outcomes, event types, connector status, outbox error codes, and SLA counters in memory; it does not add OpenTelemetry or a production exporter. No raw content is logged by the connector adapters.

Recommended exporter setup: add an OpenTelemetry SDK/exporter supported by the chosen Vercel Node runtime, send OTLP to an approved collector, scrub attributes before export, and propagate W3C trace context. Never rely on request-process memory as metric storage. Production alerting should cover latency, ticket intake failure, fallback classification, routing unassigned, workflow failure, outbox age/failure, and SLA breach counts.
