import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { localLanguageModel, prioritize } from "@/lib/intelligence";
import { retrieveEvidence } from "@/lib/knowledge";
import { recordStage, newWorkflowRun, type WorkflowRun } from "@/lib/orchestration/workflow";
import type { Channel, ChannelConnection, DeliveryJob, NormalizedInboundMessage } from "@/lib/channels/types";
import type { Organization } from "@/lib/organizations/types";
import { selectLeastUtilizedAgent } from "@/lib/routing/select-agent";

export type DemoAgent = { id: string; name: string; skills: string[]; capacity: number; availability: "available" | "busy" };
export type DemoTicket = { id: string; reference: string; organizationId: string; channel: Channel; channelConnectionId: string; externalConversationId: string; senderIdentifier: string; subject: string; text: string; category: string; priority: string; status: "OPEN" | "IN_PROGRESS" | "RESOLVED"; createdAt: string; lastInboundAt: string; firstResponseAt: string | null; resolvedAt: string | null; responseDueAt: string; resolutionDueAt: string; agentId: string | null; sentiment: string; urgency: string; evidence: Array<{ title: string; matchedTerms: string[] }>; workflowId: string; messages: Array<{ id: string; text: string; direction: "inbound" | "outbound"; channel: Channel; createdAt: string; approvalBy?: string; deliveryStatus?: string }>; };
export type DemoEvent = { id: string; organizationId: string; ticketId: string; type: string; createdAt: string; key: string };
type DemoState = { organizations: Organization[]; connections: ChannelConnection[]; agents: Record<string, DemoAgent[]>; tickets: DemoTicket[]; runs: WorkflowRun[]; jobs: DeliveryJob[]; events: DemoEvent[]; inboundIds: Set<string>; slaKeys: Set<string>; secret: string };
const root = globalThis as typeof globalThis & { __resolveosPhase3Demo?: DemoState };
const fixedNow = new Date();
function seedState(): DemoState {
  const organizations: Organization[] = [
    { id: "org_northstar", name: "Northstar Retail", slug: "northstar-retail", createdAt: fixedNow.toISOString(), status: "active", timezone: "America/New_York" },
    { id: "org_harbor", name: "Harbor Software", slug: "harbor-software", createdAt: fixedNow.toISOString(), status: "active", timezone: "Asia/Kolkata" },
  ];
  const connections = organizations.flatMap((org) => (["WEB", "EMAIL", "WHATSAPP"] as Channel[]).map((channel) => ({ id: `${org.id}_${channel.toLowerCase()}`, organizationId: org.id, channel, status: "SIMULATION" as const, lastReceivedAt: null })));
  const agents: Record<string, DemoAgent[]> = {
    org_northstar: [{ id: "north_billing", name: "Maya Chen", skills: ["billing", "account"], capacity: 8, availability: "available" }, { id: "north_ops", name: "Eli Brooks", skills: ["delivery", "technical"], capacity: 8, availability: "available" }],
    org_harbor: [{ id: "harbor_support", name: "Aarav Shah", skills: ["account", "technical"], capacity: 6, availability: "available" }, { id: "harbor_success", name: "Noor Ali", skills: ["billing", "general"], capacity: 6, availability: "available" }],
  };
  const state: DemoState = { organizations, connections, agents, tickets: [], runs: [], jobs: [], events: [], inboundIds: new Set(), slaKeys: new Set(), secret: randomBytes(32).toString("hex") };
  const scenarios = [
    ["org_northstar", "EMAIL", "Duplicate payment", "I was charged twice for the same order and urgently need help."],
    ["org_harbor", "WHATSAPP", "Login failure", "I cannot log in after resetting my password and this is frustrating."],
    ["org_northstar", "WEB", "Delivery delay", "My shipment tracking has not updated and the package is late."],
  ] as const;
  for (let i = 0; i < 42; i++) {
    const orgId = i % 3 === 1 ? "org_harbor" : "org_northstar"; const channel = (["WEB", "EMAIL", "WHATSAPP"] as Channel[])[i % 3];
    const date = new Date(fixedNow); date.setUTCDate(date.getUTCDate() - (41 - i));
    const category = ["billing", "technical", "account", "delivery", "general"][i % 5];
    const text = ["Invoice payment refund question", "Application error is not loading", "Account login verification", "Order delivery tracking", "General question"][i % 5];
    state.tickets.push({ id: `seed_${i + 1}`, reference: `ROS-DEMO-${String(i + 1).padStart(4, "0")}`, organizationId: orgId, channel, channelConnectionId: `${orgId}_${channel.toLowerCase()}`, externalConversationId: `demo-thread-${i % 9}`, senderIdentifier: `fictional-${i % 7}@example.test`, subject: text, text, category, priority: ["P1", "P2", "P3", "P4"][i % 4], status: i % 4 === 0 ? "RESOLVED" : "OPEN", createdAt: date.toISOString(), lastInboundAt: date.toISOString(), firstResponseAt: i % 3 === 0 ? new Date(date.getTime() + 40 * 60_000).toISOString() : null, resolvedAt: i % 4 === 0 ? new Date(date.getTime() + 8 * 60 * 60_000).toISOString() : null, responseDueAt: new Date(date.getTime() + 4 * 60 * 60_000).toISOString(), resolutionDueAt: new Date(date.getTime() + 24 * 60 * 60_000).toISOString(), agentId: state.agents[orgId][i % 2].id, sentiment: "neutral", urgency: "low", evidence: [], workflowId: "", messages: [] });
  }
  for (const [orgId, channel, subject, text] of scenarios) { const count = state.tickets.filter((ticket) => ticket.organizationId === orgId).length; const date = new Date(fixedNow); date.setUTCDate(date.getUTCDate() - count); state.tickets.push({ id: `sample_${channel.toLowerCase()}`, reference: `ROS-SAMPLE-${channel}`, organizationId: orgId, channel, channelConnectionId: `${orgId}_${channel.toLowerCase()}`, externalConversationId: `sample-${channel.toLowerCase()}`, senderIdentifier: "fictional-customer@example.test", subject, text, category: "general", priority: "P4", status: "OPEN", createdAt: date.toISOString(), lastInboundAt: date.toISOString(), firstResponseAt: null, resolvedAt: null, responseDueAt: new Date(date.getTime() + 86_400_000).toISOString(), resolutionDueAt: new Date(date.getTime() + 3 * 86_400_000).toISOString(), agentId: null, sentiment: "neutral", urgency: "low", evidence: [], workflowId: "", messages: [] }); }
  return state;
}
export function demoEnabled() { return process.env.NODE_ENV !== "production" && process.env.RESOLVEOS_DEMO_MODE !== "false"; }
export function demoState() { if (!root.__resolveosPhase3Demo) root.__resolveosPhase3Demo = seedState(); return root.__resolveosPhase3Demo; }
export function resetDemoState() { root.__resolveosPhase3Demo = seedState(); return root.__resolveosPhase3Demo; }
export function demoSessionToken(organizationId: string) { const state = demoState(); if (!state.organizations.some((org) => org.id === organizationId)) throw new Error("DEMO_ORGANIZATION_NOT_FOUND"); const payload = Buffer.from(JSON.stringify({ organizationId, role: "owner", userId: "local-demo-owner" })).toString("base64url"); return `${payload}.${createHmac("sha256", state.secret).update(payload).digest("base64url")}`; }
export function organizationFromDemoToken(token?: string | null) { if (!token || !demoEnabled()) return null; const [payload, signature] = token.split("."); if (!payload || !signature) return null; const state = demoState(); const expected = createHmac("sha256", state.secret).update(payload).digest(); let supplied: Buffer; try { supplied = Buffer.from(signature, "base64url"); } catch { return null; } if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null; try { const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { organizationId: string; role: string; userId: string }; return state.organizations.find((org) => org.id === session.organizationId && org.status === "active") ? session : null; } catch { return null; } }
export function connectionFor(orgId: string, channel: Channel) { return demoState().connections.find((connection) => connection.organizationId === orgId && connection.channel === channel) ?? null; }
export async function ingestDemoMessage(message: NormalizedInboundMessage) {
  const state = demoState(); const connection = state.connections.find((item) => item.id === message.channelConnectionId && item.organizationId === message.organizationId && item.channel === message.channel);
  if (!connection) throw new Error("CHANNEL_CONNECTION_NOT_FOUND");
  const dedupeKey = `${connection.id}:${message.providerMessageId}`;
  const duplicate = state.inboundIds.has(dedupeKey); if (duplicate) return { duplicate: true, ticket: state.tickets.find((item) => item.organizationId === message.organizationId && item.externalConversationId === (message.externalConversationId ?? message.providerMessageId)) ?? null };
  state.inboundIds.add(dedupeKey); connection.lastReceivedAt = message.receivedAt;
  const existing = state.tickets.find((item) => item.organizationId === message.organizationId && item.channelConnectionId === connection.id && item.externalConversationId === (message.externalConversationId ?? message.providerMessageId) && item.status !== "RESOLVED");
  if (existing) { existing.messages.push({ id: crypto.randomUUID(), text: message.text, direction: "inbound", channel: message.channel, createdAt: message.receivedAt }); existing.messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt)); existing.lastInboundAt = existing.lastInboundAt > message.receivedAt ? existing.lastInboundAt : message.receivedAt; state.events.push({ id: crypto.randomUUID(), organizationId: existing.organizationId, ticketId: existing.id, type: "INBOUND_MESSAGE_ADDED", createdAt: message.receivedAt, key: dedupeKey }); return { duplicate: false, ticket: existing }; }
  const text = `${message.subject ?? ""} ${message.text}`; const classification = await localLanguageModel.classifyTicket({ subject: message.subject ?? message.text.slice(0, 120), description: message.text }); const priority = prioritize(text, classification.category);
  let run = newWorkflowRun(message.organizationId, "pending"); run = recordStage(run, "NORMALIZED", "COMPLETED", `${message.channel} inbound normalized; attachments ignored.`); run = recordStage(run, "CLASSIFIED", "COMPLETED", `${classification.category}; ${classification.sentiment} sentiment; ${classification.urgency} urgency.`); run = recordStage(run, "PRIORITIZED", "COMPLETED", `${priority.priority}; ${priority.reasons.join("; ")}.`);
  const evidence = retrieveEvidence(text, seededArticles, classification.category); run = recordStage(run, "RETRIEVED", evidence.length ? "COMPLETED" : "SKIPPED", evidence.length ? `${evidence.length} knowledge article(s) matched.` : "No knowledge article matched.");
  const active = (agentId: string) => state.tickets.filter((ticket) => ticket.organizationId === message.organizationId && ticket.agentId === agentId && ticket.status !== "RESOLVED").length;
  const assigned = selectLeastUtilizedAgent(state.agents[message.organizationId] ?? [], classification.category, active);
  const now = new Date(message.receivedAt); const id = crypto.randomUUID(); run = { ...run, ticketId: id };
  const needsSupervisorReview = classification.urgency === "critical" || !assigned;
  run = recordStage(run, "ROUTED", needsSupervisorReview ? "REQUIRES_REVIEW" : "COMPLETED", !assigned ? "No eligible skilled agent; ticket remains unassigned." : classification.urgency === "critical" ? `Critical-impact ticket routed to ${assigned.name}; supervisor review flagged.` : `Routed to ${assigned.name} by minimum utilization.`);
  run = recordStage(run, "AWAITING_STAFF", "COMPLETED", "Reply approval is required before any delivery.");
  const sla = { P1: [15, 240], P2: [60, 480], P3: [240, 1440], P4: [1440, 4320] }[priority.priority];
  const ticket: DemoTicket = { id, reference: `ROS-${id.slice(0, 8).toUpperCase()}`, organizationId: message.organizationId, channel: message.channel, channelConnectionId: connection.id, externalConversationId: message.externalConversationId ?? message.providerMessageId, senderIdentifier: message.senderIdentifier, subject: message.subject ?? message.text.slice(0, 120), text: message.text, category: classification.category, priority: priority.priority, status: "OPEN", createdAt: now.toISOString(), lastInboundAt: now.toISOString(), firstResponseAt: null, resolvedAt: null, responseDueAt: new Date(now.getTime() + sla[0] * 60_000).toISOString(), resolutionDueAt: new Date(now.getTime() + sla[1] * 60_000).toISOString(), agentId: assigned?.id ?? null, sentiment: classification.sentiment, urgency: classification.urgency, evidence: evidence.map((item) => ({ title: item.title, matchedTerms: item.matchedTerms })), workflowId: run.id, messages: [{ id: crypto.randomUUID(), text: message.text, direction: "inbound", channel: message.channel, createdAt: now.toISOString() }] };
  run = { ...run, ticketId: ticket.id }; state.tickets.unshift(ticket); state.runs.unshift(run); state.events.push({ id: crypto.randomUUID(), organizationId: ticket.organizationId, ticketId: ticket.id, type: "INBOUND_TICKET_CREATED", createdAt: now.toISOString(), key: dedupeKey });
  return { duplicate: false, ticket };
}
export const seededArticles = [
  { id: "kb-billing", title: "Payment and refund status", category: "billing", tags: ["refund", "payment", "duplicate charge"], body: "Review payment status in billing history. Completed refunds can take several business days to appear. For a duplicate charge, share charge dates and the last four digits of the payment method." },
  { id: "kb-account", title: "Account access help", category: "account", tags: ["login", "password", "verification"], body: "Use password reset and check your inbox and spam folder for verification. If your account remains locked, contact support with the account email." },
  { id: "kb-delivery", title: "Tracking an order", category: "delivery", tags: ["tracking", "shipment", "package"], body: "Open order history to view tracking. If there has been no update beyond the estimated date, contact support with your order reference." },
  { id: "kb-technical", title: "Troubleshooting app errors", category: "technical", tags: ["error", "crash", "timeout"], body: "Restart the app and check your network. If the error continues, note the exact message, when it began, and the device or browser you are using." },
];
