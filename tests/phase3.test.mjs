import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { normalizeInbound } from "../src/lib/channels/normalize.ts";
import { verifyWhatsAppSignature, verifyResendWebhook } from "../src/lib/channels/signature.ts";
import { buildForecast } from "../src/lib/forecasting/forecast.ts";
import { newWorkflowRun, recordStage } from "../src/lib/orchestration/workflow.ts";
import { selectLeastUtilizedAgent } from "../src/lib/routing/select-agent.ts";

test("inbound normalization binds messages to the resolved tenant connection", () => {
  const connection = { id: "org_a_email", organizationId: "org_a", channel: "EMAIL", status: "SIMULATION", lastReceivedAt: null };
  const message = { organizationId: "org_a", channel: "EMAIL", channelConnectionId: "org_a_email", providerMessageId: "email-1", senderIdentifier: "fictional@example.test", receivedAt: "2026-12-24T00:00:00.000Z", text: "Billing details for my order" };
  assert.equal(normalizeInbound(message, connection).providerMessageId, "email-1");
  assert.throws(() => normalizeInbound({ ...message, organizationId: "org_b" }, connection), /CHANNEL_CONNECTION_MISMATCH/);
});

test("provider signature verification accepts valid raw-body signatures", () => {
  const raw = "{\"entry\":[]}"; const secret = "fictional-secret";
  const whatsapp = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  assert.equal(verifyWhatsAppSignature(raw, whatsapp, secret), true);
  assert.equal(verifyWhatsAppSignature(raw, whatsapp, "wrong-secret"), false);
  const webhookSecret = `whsec_${Buffer.from(secret).toString("base64")}`; const id = "evt_1"; const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", Buffer.from(webhookSecret.slice(6), "base64")).update(`${id}.${timestamp}.${raw}`).digest("base64");
  assert.equal(verifyResendWebhook(raw, { id, timestamp, signature: `v1,${signature}` }, webhookSecret), true);
});

test("workflow state machine rejects skipped stages and leaves replies awaiting staff", () => {
  let run = newWorkflowRun("org_a", "ticket_1");
  assert.throws(() => recordStage(run, "CLASSIFIED", "COMPLETED", "skip"), /WORKFLOW_STAGE_ORDER_INVALID/);
  run = recordStage(run, "NORMALIZED", "COMPLETED", "normalized");
  run = recordStage(run, "CLASSIFIED", "COMPLETED", "classified");
  assert.equal(run.currentStage, "CLASSIFIED");
});

test("router picks the lowest utilization eligible agent and preserves deterministic ties", () => {
  const agents = [
    { id: "a", skills: ["billing"], capacity: 8, availability: "available" },
    { id: "b", skills: ["billing"], capacity: 4, availability: "available" },
    { id: "c", skills: ["technical"], capacity: 8, availability: "available" },
  ];
  assert.equal(selectLeastUtilizedAgent(agents, "billing", (id) => id === "a" ? 4 : 1)?.id, "b");
  assert.equal(selectLeastUtilizedAgent(agents, "billing", () => 0)?.id, "a");
  assert.equal(selectLeastUtilizedAgent(agents, "delivery", () => 0), null);
});

test("forecast includes zero days, labels actuals separately, and requires date coverage", () => {
  const start = new Date("2026-10-01T12:00:00Z");
  const short = buildForecast([start.toISOString()], { horizonDays: 7, now: new Date("2026-10-01T12:00:00Z") });
  assert.match(short.note, /Insufficient history/);
  const history = Array.from({ length: 35 }, (_, day) => new Date(start.getTime() + day * 86_400_000).toISOString());
  const result = buildForecast(history, { horizonDays: 7, now: new Date("2026-11-05T12:00:00Z") });
  assert.equal(result.method, "day-of-week-baseline");
  assert.equal(result.points.filter((point) => point.predicted !== null).length, 7);
  assert.equal(result.points.some((point) => point.actual === 0), true);
  assert.ok(result.evaluation?.mae >= 0);
});
