export type RoutableAgent = { id: string; skills: string[]; capacity: number; availability: string };
export function selectLeastUtilizedAgent<T extends RoutableAgent>(agents: T[], category: string, activeCount: (agentId: string) => number) {
  const eligible = agents.filter((agent) => agent.availability === "available" && agent.skills.includes(category) && agent.capacity > 0);
  eligible.sort((a, b) => activeCount(a.id) / a.capacity - activeCount(b.id) / b.capacity || a.id.localeCompare(b.id));
  return eligible[0] ?? null;
}
