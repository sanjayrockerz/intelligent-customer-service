import { NextResponse } from "next/server";
import { z } from "zod";
import { demoContext } from "@/lib/demo/session";
import { demoEnabled, demoState, ingestDemoMessage } from "@/lib/demo/store";
import { normalizeInbound } from "@/lib/channels/normalize";
import { channels } from "@/lib/channels/types";
import { logOperation, requestIds } from "@/lib/observability/telemetry";

const inputSchema = z.object({ channel: z.enum(channels), senderIdentifier: z.string().trim().min(3).max(200), subject: z.string().trim().max(160).optional(), text: z.string().trim().min(10).max(12000), providerMessageId: z.string().trim().max(200).optional() });
export async function POST(request: Request) {
  const started = performance.now(); const ids = requestIds(request);
  if (!demoEnabled()) return NextResponse.json({ error: "Simulation is disabled." }, { status: 404 });
  const context = await demoContext(); if (!context || !["owner", "supervisor"].includes(context.role)) return NextResponse.json({ error: "Select a demo organization with supervisor access." }, { status: 403 });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: "Check the channel, sender and message text." }, { status: 400 });
  const body = parsed.data; const state = demoState(); const connection = state.connections.find((item) => item.organizationId === context.organizationId && item.channel === body.channel);
  if (!connection) return NextResponse.json({ error: "Channel connection was not found for the active organization." }, { status: 404 });
  try {
    const normalized = normalizeInbound({ organizationId: context.organizationId, channel: body.channel, channelConnectionId: connection.id, providerMessageId: body.providerMessageId ?? `sim_${crypto.randomUUID()}`, externalConversationId: body.senderIdentifier, senderIdentifier: body.senderIdentifier, receivedAt: new Date().toISOString(), subject: body.subject, text: body.text }, connection);
    const result = await ingestDemoMessage(normalized); logOperation({ ...ids, route: "/api/channels/simulate", operation: "channel.inbound", durationMs: Math.round(performance.now()-started), outcome: "ok", organizationId: context.organizationId, connector: body.channel, stage: "AWAITING_STAFF" }); return NextResponse.json({ ...result, mode: "SIMULATED", label: "Local simulation; no provider was contacted." }, { status: result.duplicate ? 200 : 201 });
  } catch (error) { const code = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : "NORMALIZATION_ERROR"; logOperation({ ...ids, route: "/api/channels/simulate", operation: "channel.inbound", durationMs: Math.round(performance.now()-started), outcome: "error", organizationId: context.organizationId, connector: body.channel, stage: code }); return NextResponse.json({ error: code }, { status: 400 }); }
}
