export const categories = ["billing", "technical", "account", "delivery", "general"] as const;
export type Category = (typeof categories)[number];
export type Priority = "P1" | "P2" | "P3" | "P4";

const signals: Record<Exclude<Category, "general">, string[]> = {
  billing: ["refund", "charged", "payment", "invoice", "deducted", "duplicate charge", "double charge"],
  technical: ["crash", "error", "bug", "timeout", "not loading", "server", "failed", "failure"],
  account: ["login", "password", "locked account", "sign in", "verification", "verify"],
  delivery: ["shipment", "delivery", "tracking", "package", "dispatched", "order status"],
};

export function classify(text: string) {
  const normalized = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const scores = Object.fromEntries(Object.entries(signals).map(([category, terms]) => [category, terms.reduce((sum, term) => sum + (normalized.includes(term) ? (term.includes(" ") ? 2 : 1) : 0), 0)])) as Record<Exclude<Category, "general">, number>;
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const [winner, score] = ranked[0];
  const category = score ? winner as Category : "general";
  const matchedSignals = category === "general" ? [] : signals[category].filter((term) => normalized.includes(term));
  const runnerUp = ranked[1]?.[1] ?? 0;
  const confidence = score ? Math.round(Math.min(0.96, 0.56 + score * 0.08 + (score > runnerUp ? 0.05 : 0))) : 0.35;
  return { category, confidence, matchedSignals, source: "rules" as const, explanation: score ? `Matched ${matchedSignals.join(", ")}; this category had the strongest rule score.` : "No category signals matched, so this request is in General." };
}

export function prioritize(text: string, category: Category) {
  const value = text.toLowerCase();
  const reasons: string[] = [];
  let score = 0;
  if (/all customers|everyone|entire team|system wide|outage|cannot access checkout/.test(value)) { score += 5; reasons.push("Broad service impact"); }
  if (/urgent|immediately|asap|right away/.test(value)) { score += 2; reasons.push("Time-sensitive language"); }
  if (/double charge|charged twice|deducted twice|fraud|account locked/.test(value)) { score += 2; reasons.push("High-risk customer impact"); }
  if (category === "billing" || category === "account") score += 1;
  if (!reasons.length) reasons.push("No explicit urgent or broad-impact signals");
  const priority: Priority = score >= 6 ? "P1" : score >= 4 ? "P2" : score >= 2 ? "P3" : "P4";
  const slas = { P1: [15, 240], P2: [60, 480], P3: [240, 1440], P4: [1440, 4320] } as const;
  return { priority, score, reasons, responseSlaMinutes: slas[priority][0], resolutionSlaMinutes: slas[priority][1] };
}
