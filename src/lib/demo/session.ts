import { cookies } from "next/headers";
import { demoEnabled, demoState, organizationFromDemoToken, type DemoTicket } from "./store";
import { ResendEmailConnector } from "@/lib/connectors/resend";
import { WhatsAppCloudConnector } from "@/lib/connectors/whatsapp";
import type { Channel } from "@/lib/channels/types";
import { InMemoryTenantTicketRepository } from "@/lib/tickets/repository";

export async function demoContext() {
  if (!demoEnabled()) return null;
  const jar = await cookies(); const session = organizationFromDemoToken(jar.get("resolveos_demo_session")?.value);
  if (!session) return null;
  return { organizationId: session.organizationId, role: session.role, userId: session.userId };
}

export function channelStatus(channel: Channel) {
  if (channel === "EMAIL") return new ResendEmailConnector().status();
  if (channel === "WHATSAPP") return new WhatsAppCloudConnector().status();
  return "SIMULATION" as const;
}

export function tenantTicket(organizationId: string, ticketId: string): DemoTicket | null {
  // Always scope the resource lookup and role context together.
  return demoState().tickets.find((ticket) => ticket.organizationId === organizationId && ticket.id === ticketId) ?? null;
}
export function tenantTicketRepository() { return new InMemoryTenantTicketRepository(demoState().tickets); }
