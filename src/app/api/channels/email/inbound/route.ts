import { NextResponse } from "next/server";
import { ResendEmailConnector } from "@/lib/connectors/resend";
import { demoState, demoEnabled, ingestDemoMessage } from "@/lib/demo/store";
import { normalizeInbound } from "@/lib/channels/normalize";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!process.env.EMAIL_WEBHOOK_SECRET) return NextResponse.json({ error: "Email webhook is not configured." }, { status: 503 });
  const raw = await request.text(); if (Buffer.byteLength(raw, "utf8") > 1_000_000) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  const connector = new ResendEmailConnector(); const valid = connector.verifyWebhook(raw, { id: request.headers.get("svix-id"), timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature") });
  if (!valid) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  if (!demoEnabled()) return NextResponse.json({ error: "A durable registered channel connection is required before live inbound processing." }, { status: 503 });
  const organizationId = process.env.EMAIL_ORGANIZATION_ID; const connectionId = process.env.EMAIL_CHANNEL_CONNECTION_ID;
  const connection = demoState().connections.find((item) => item.id === connectionId && item.organizationId === organizationId && item.channel === "EMAIL");
  if (!connection) return NextResponse.json({ error: "Email channel connection is not registered for an organization." }, { status: 503 });
  try { const payload = JSON.parse(raw) as unknown; const normalized = normalizeInbound(connector.normalizeInbound(payload, connection), connection); const result = await ingestDemoMessage(normalized); return NextResponse.json({ accepted: true, duplicate: result.duplicate, ticketId: result.ticket?.id ?? null }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unsupported email payload." }, { status: 422 }); }
}
