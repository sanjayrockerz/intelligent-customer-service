import type { DemoTicket } from "@/lib/demo/store";

export interface TenantTicketRepository {
  getByIdForOrganization(organizationId: string, ticketId: string): Promise<DemoTicket | null>;
  listForOrganization(organizationId: string, filters?: { status?: string; query?: string; offset?: number; limit?: number }): Promise<{ tickets: DemoTicket[]; total: number }>;
}

/** Development adapter only. Replace storage while keeping tenant predicates in the repository contract. */
export class InMemoryTenantTicketRepository implements TenantTicketRepository {
  constructor(private readonly allTickets: DemoTicket[]) {}
  async getByIdForOrganization(organizationId: string, ticketId: string) { return this.allTickets.find((ticket) => ticket.organizationId === organizationId && ticket.id === ticketId) ?? null; }
  async listForOrganization(organizationId: string, filters: { status?: string; query?: string; offset?: number; limit?: number } = {}) {
    const query = filters.query?.toLowerCase() ?? "";
    const matched = this.allTickets.filter((ticket) => ticket.organizationId === organizationId && (!filters.status || ticket.status === filters.status) && (!query || `${ticket.reference} ${ticket.subject}`.toLowerCase().includes(query)));
    const offset = Math.max(0, filters.offset ?? 0); const limit = Math.min(100, Math.max(1, filters.limit ?? 25));
    return { tickets: matched.slice(offset, offset + limit), total: matched.length };
  }
}
