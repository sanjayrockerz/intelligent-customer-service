export const categories = ["billing", "technical", "account", "delivery", "general"] as const;
export type Category = (typeof categories)[number];
export type Priority = "P1" | "P2" | "P3" | "P4";

export type Sentiment = "positive" | "neutral" | "negative" | "distressed";
export type Urgency = "low" | "normal" | "high" | "critical";
export type ClassificationInput = { subject: string; description: string };
export type ClassificationResult = ReturnType<typeof classify> & ReturnType<typeof analyzeSignals>;
export type ReplyDraftInput = { subject: string; description: string; category: Category; evidence: Array<{ title: string; excerpt: string }> };
export type ReplyDraftResult = { body: string; evidenceTitles: string[]; source: "rules" };
export interface LanguageModelProvider {
  classifyTicket(input: ClassificationInput): Promise<ClassificationResult>;
  draftReply(input: ReplyDraftInput): Promise<ReplyDraftResult>;
}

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

export function analyzeSignals(text: string) {
  const value = text.toLowerCase();
  const distress = /(?:desperate|panicking|panic|devastated|furious|angry|scared|cannot afford|can't afford|emergency|help me now)/.test(value);
  const negative = /(?:frustrated|disappointed|upset|broken|terrible|unacceptable|still not|never worked|failed|wrong)/.test(value);
  const positive = /(?:thank you|thanks|great|appreciate|happy|working now)/.test(value);
  const explicitUrgency = /(?:urgent|immediately|asap|right away|today|critical|outage|everyone|all customers)/.test(value);
  const sentiment: Sentiment = distress ? "distressed" : negative ? "negative" : positive ? "positive" : "neutral";
  const urgency: Urgency = /(?:outage|everyone|all customers|system wide|entire team)/.test(value) ? "critical" : distress || explicitUrgency ? "high" : negative ? "normal" : "low";
  const sentimentReasons = [distress && "distress language", negative && "negative experience language", positive && "positive language"].filter(Boolean) as string[];
  const urgencyReasons = [urgency === "critical" && "broad impact language", distress && "distress language", explicitUrgency && "explicit time pressure"].filter(Boolean) as string[];
  return { sentiment, sentimentReasons, urgency, urgencyReasons };
}

export const localLanguageModel: LanguageModelProvider = {
  async classifyTicket(input) {
    const text = `${input.subject} ${input.description}`;
    return { ...classify(text), ...analyzeSignals(text) };
  },
  async draftReply(input) {
    const evidenceTitles = input.evidence.map((item) => item.title);
    const context = input.evidence.length
      ? `I found a relevant help article, “${evidenceTitles[0]}.” ${input.evidence[0].excerpt}`
      : "I’m reviewing the details and will follow up with the next steps shortly.";
    return {
      body: `Hi,\n\nThanks for contacting us about “${input.subject}.” I understand this is important. ${context}\n\nIf this doesn’t resolve the issue, please reply with any additional details and we’ll continue helping.\n\nBest,\nSupport`,
      evidenceTitles,
      source: "rules",
    };
  },
};
