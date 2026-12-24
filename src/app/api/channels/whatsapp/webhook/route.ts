import { NextResponse } from "next/server";
import { WhatsAppCloudConnector } from "@/lib/connectors/whatsapp";
import { demoState, demoEnabled, ingestDemoMessage } from "@/lib/demo/store";
import { normalizeInbound } from "@/lib/channels/normalize";

export const runtime = "nodejs";
export function GET(request: Request) { const url = new URL(request.url); const mode = url.searchParams.get("hub.mode"); const token = url.searchParams.get("hub.verify_token"); const challenge = url.searchParams.get("hub.challenge"); if (mode !== "subscribe" || !process.env.WHATSAPP_VERIFY_TOKEN || token !== process.env.WHATSAPP_VERIFY_TOKEN || !challenge) return new Response("Forbidden", { status: 403 }); return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } }); }
export async function POST(request: Request) {
  const raw = await request.text(); if (Buffer.byteLength(raw, "utf8") > 1_000_000) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  const connector = new WhatsAppCloudConnector(); if (!connector.verifyWebhook(raw, request.headers.get("x-hub-signature-256"))) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  if (!demoEnabled()) return NextResponse.json({ error: "A durable registered channel connection is required before live inbound processing." }, { status: 503 });
  const organizationId = process.env.WHATSAPP_ORGANIZATION_ID; const connectionId = process.env.WHATSAPP_CHANNEL_CONNECTION_ID;
  const connection = demoState().connections.find((item) => item.id === connectionId && item.organizationId === organizationId && item.channel === "WHATSAPP");
  if (!connection) return NextResponse.json({ error: "WhatsApp channel connection is not registered for an organization." }, { status: 503 });
  try { const payload = JSON.parse(raw) as unknown; const messages = connector.normalizeInbound(payload, connection); const results = await Promise.all(messages.map((item) => ingestDemoMessage(normalizeInbound(item, connection)))); return NextResponse.json({ accepted: results.length, duplicates: results.filter((item) => item.duplicate).length }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unsupported WhatsApp payload." }, { status: 422 }); }
}
