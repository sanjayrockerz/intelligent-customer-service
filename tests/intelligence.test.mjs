import test from "node:test";
import assert from "node:assert/strict";
import { classify, prioritize } from "../src/lib/intelligence.ts";

test("classifies each supported category from explicit signals", () => {
  assert.equal(classify("Refund my payment, I was charged twice").category, "billing");
  assert.equal(classify("The app keeps crashing with a timeout error").category, "technical");
  assert.equal(classify("I cannot sign in after password verification").category, "account");
  assert.equal(classify("Tracking my package shipment").category, "delivery");
});
test("unknown and empty requests fall back to general", () => {
  assert.equal(classify("").category, "general");
  assert.equal(classify("I have a question about something").category, "general");
});
test("normalizes case and punctuation", () => {
  assert.equal(classify("PAYMENT!!! was DEDUCTED twice.").category, "billing");
});
test("multi-signal category wins; stable ties are deterministic", () => {
  assert.equal(classify("payment charged failed during login").category, "billing");
  assert.equal(classify("payment login").category, "account");
});
test("urgent duplicate charge is high but broad outage is critical", () => {
  const duplicate = prioritize("Payment deducted twice, please refund urgently", "billing");
  const outage = prioritize("All customers cannot access checkout, urgent outage", "technical");
  assert.equal(duplicate.priority, "P2");
  assert.equal(duplicate.responseSlaMinutes, 60);
  assert.equal(outage.priority, "P1");
  assert.equal(outage.resolutionSlaMinutes, 240);
});
test("no urgent signal receives a lower priority and a documented fallback reason", () => {
  const result = prioritize("One invoice has a typo", "billing");
  assert.equal(result.priority, "P4");
  assert.ok(result.reasons.length > 0);
});
