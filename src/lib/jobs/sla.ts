import { demoState } from "@/lib/demo/store";

export function evaluateDemoSla(organizationId: string, now = new Date()) {
  const state = demoState(); let warnings = 0; let breaches = 0; let duplicates = 0;
  for (const ticket of state.tickets.filter((item) => item.organizationId === organizationId && item.status !== "RESOLVED")) {
    const policies = [
      { type: "FIRST_RESPONSE", due: ticket.responseDueAt, satisfied: Boolean(ticket.firstResponseAt) },
      { type: "RESOLUTION", due: ticket.resolutionDueAt, satisfied: Boolean(ticket.resolvedAt) },
    ];
    for (const policy of policies) {
      if (policy.satisfied) continue;
      const remaining = new Date(policy.due).getTime() - now.getTime();
      const stateName = remaining <= 0 ? "BREACHED" : remaining <= 60 * 60_000 ? "WARNING" : "ON_TRACK";
      if (stateName === "ON_TRACK") continue;
      const key = `${ticket.id}:phase2-default:${policy.type}:${stateName}:v1`;
      if (state.slaKeys.has(key)) { duplicates++; continue; }
      state.slaKeys.add(key); state.events.push({ id: crypto.randomUUID(), organizationId, ticketId: ticket.id, type: `SLA_${policy.type}_${stateName}`, createdAt: now.toISOString(), key });
      if (stateName === "BREACHED") breaches++; else warnings++;
    }
  }
  return { warnings, breaches, duplicates, evaluated: state.tickets.filter((ticket) => ticket.organizationId === organizationId && ticket.status !== "RESOLVED").length, mode: "local in-memory; no scheduler is active" };
}
