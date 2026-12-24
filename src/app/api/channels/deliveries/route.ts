import { NextResponse } from "next/server";
import { z } from "zod";
import { demoContext } from "@/lib/demo/session";
import { demoEnabled, demoState } from "@/lib/demo/store";
import { tenantTicket } from "@/lib/demo/session";
import { processDemoDelivery } from "@/lib/channels/outbox";
import { logOperation, requestIds } from "@/lib/observability/telemetry";

const input = z.object({ ticketId: z.string().min(1), body: z.string().trim().min(1).max(12000) });
export async function POST(request: Request) {
  if (!demoEnabled()) return NextResponse.json({ error: "Local delivery queue is disabled." }, { status: 404 });
  const context = await demoContext(); if (!context || !["owner", "supervisor"].includes(context.role)) return NextResponse.json({ error: "Supervisor access is required." }, { status: 403 });
  const parsed = input.safeParse(await request.json().catch(() => null)); if (!parsed.success) return NextResponse.json({ error: "Select a ticket and write a reply." }, { status: 400 });
  const ticket = tenantTicket(context.organizationId, parsed.data.ticketId); if (!ticket || ticket.status === "RESOLVED") return NextResponse.json({ error: "Ticket not found or already resolved." }, { status: 404 });
  if (ticket.channel === "WHATSAPP" && Date.now() - new Date(ticket.lastInboundAt).getTime() > 24 * 60 * 60 * 1000 && !process.env.WHATSAPP_APPROVED_TEMPLATE_NAME) return NextResponse.json({ error: "The WhatsApp service window has closed. Configure an eligible approved template before sending." }, { status: 409 });
  const state = demoState(); const now = new Date().toISOString(); const messageId = crypto.randomUUID();
  const job = { id: crypto.randomUUID(), organizationId: context.organizationId, ticketId: ticket.id, channelConnectionId: ticket.channelConnectionId, messageId, channel: ticket.channel, status: "PENDING" as const, attemptCount: 0, nextAttemptAt: now, recipient: ticket.senderIdentifier, subject: `Re: ${ticket.subject}`, body: parsed.data.body, lastInboundAt: ticket.lastInboundAt, threadId: ticket.externalConversationId, createdAt: now, updatedAt: now };
  ticket.messages.push({ id: messageId, text: parsed.data.body, direction: "outbound", channel: ticket.channel, createdAt: now, approvalBy: context.userId, deliveryStatus: "PENDING" });
  state.jobs.unshift(job); logOperation({ ...requestIds(request), route: "/api/channels/deliveries", operation: "delivery.approve_and_enqueue", durationMs: 0, outcome: "ok", organizationId: context.organizationId, connector: ticket.channel, stage: "PENDING" });
  return NextResponse.json({ job, approvalRequired: false, approvedBy: context.userId, note: "Staff approved. The delivery is queued; it is not marked sent until the worker receives a provider response or explicit simulation result." }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!demoEnabled()) return NextResponse.json({ error: "Local delivery queue is disabled." }, { status: 404 });
  const context = await demoContext(); if (!context || !["owner", "supervisor"].includes(context.role)) return NextResponse.json({ error: "Supervisor access is required." }, { status: 403 });
  const body = await request.json().catch(() => null) as { jobId?: string } | null; if (!body?.jobId) return NextResponse.json({ error: "A delivery job id is required." }, { status: 400 });
  const started = performance.now(); const result = await processDemoDelivery(context.organizationId, body.jobId); logOperation({ ...requestIds(request), route: "/api/channels/deliveries", operation: "delivery.process", durationMs: Math.round(performance.now()-started), outcome: result.ok ? "ok" : "error", organizationId: context.organizationId, connector: result.job?.channel, retryCount: result.job?.attemptCount }); return NextResponse.json({ ...result, simulation: result.ok && result.job?.status === "SIMULATED_DELIVERED" }, { status: result.ok ? 200 : 409 });
}
