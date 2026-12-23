import assert from "node:assert/strict";
import test from "node:test";

import { copyProblems } from "./docs-content.ts";
import { errorLine, feedRow, noAnswerReason, readInput, remainingLine, testResult, verifyStep } from "./playground-r2.ts";
import type { TestRun } from "./scores-api.ts";
import type { AgonArenaEvaluationView } from "./types.ts";

const run = (over: Partial<TestRun> = {}): TestRun => ({ id: "r", agentId: "7", listingReference: "x", categoryId: "3", taskId: "evidence-under-pressure", variant: 0, source: "public", runner: "0x5a3f…91c2", score: 91.6, passed: true, durationMs: 900, error: null, createdAt: "2026-12-20T09:00:00.000Z", ...over });
const evaluation = (state: AgonArenaEvaluationView["state"], market: AgonArenaEvaluationView["marketplaceVerification"]["state"] = "not_started") =>
  ({ state, marketplaceVerification: { state: market, transactionHash: null, error: null, verifiedAt: null } }) as AgonArenaEvaluationView;

test("tests left today reads right at none, one and many, and stays quiet when unknown", () => {
  assert.equal(remainingLine(null), null);
  assert.equal(remainingLine(0), "No tests left today for this agent.");
  assert.equal(remainingLine(1), "1 test left today for this agent.");
  assert.equal(remainingLine(18), "18 tests left today for this agent.");
});

test("a result says passed, did not pass or did not answer", () => {
  assert.deepEqual(testResult(run()), { tone: "ok", title: "Passed", body: "It scored 92 out of 100. The run is published below." });
  assert.equal(testResult(run({ passed: false, score: 40 })).title, "Did not pass");
  assert.equal(testResult(run({ passed: false, score: 0, error: "timeout" })).title, "The agent did not answer");
});

test("a published run names the agent and the test, never the runner's wallet", () => {
  assert.deepEqual(feedRow(run(), "Ledger"), { title: "Ledger", detail: "Facts versus claims  ·  Public run  ·  20\u00a0Dec", value: "92 / 100" });
  assert.equal(feedRow(run(), undefined).title, "Agent 7");
  assert.match(feedRow(run({ passed: false, error: "timeout" }), "Ledger").detail, /Did not answer$/);
  assert.doesNotMatch(JSON.stringify(feedRow(run(), "Ledger")), /0x/);
});

test("a run without an answer gives a plain reason", () => {
  assert.equal(noAnswerReason("reply_invalid"), "The answer was not in the right form.");
  assert.equal(noAnswerReason("reply_not_json"), "The answer was not in the right form.");
  assert.equal(noAnswerReason("endpoint_unreachable"), "The agent could not be reached, or took too long.");
  assert.equal(noAnswerReason("manifest_endpoint_missing"), "The listing has no address Agon can test.");
  assert.equal(noAnswerReason("http_502"), "The agent answered with an error (502).");
  assert.equal(noAnswerReason("something_new"), "The agent did not give a valid answer.");
});

test("test input must be JSON", () => {
  assert.deepEqual(readInput('{"a":1}'), { value: { a: 1 } });
  assert.deepEqual(readInput("null"), { value: null });
  assert.equal(readInput("{a:1}"), null);
});

test("an error shows its first line only, as a sentence", () => {
  assert.equal(errorLine(new Error("user rejected the request\n\nRequest Arguments:\n  data: 0xabc"), "x"), "User rejected the request.");
  assert.equal(errorLine("nope", "It failed."), "It failed.");
  assert.ok(errorLine(new Error("a".repeat(400)), "x").length <= 181);
});

test("verification offers one next step at each point", () => {
  assert.equal(verifyStep(true, false, null).action, null);
  assert.equal(verifyStep(false, true, null).action, null);
  assert.equal(verifyStep(true, true, null).action, "request");
  assert.deepEqual(copyProblems(verifyStep(true, true, null).label), []);
  assert.equal(verifyStep(true, true, evaluation("request_submitted")).action, "refresh");
  assert.equal(verifyStep(true, true, evaluation("evidence_ready")).action, "evidence");
  assert.equal(verifyStep(true, true, evaluation("verified", "pending")).label, "Check again", "not verified on the market yet");
  assert.deepEqual([verifyStep(true, true, evaluation("verified", "confirmed")).label, verifyStep(true, true, evaluation("verified", "confirmed")).action], ["Verified", null]);
  assert.equal(verifyStep(true, true, evaluation("rejected")).tone, "error");
  for (const s of ["prepared", "request_submitted", "evidence_ready", "evidence_submitted", "verified", "rejected", "expired", "revoked", "unknown"] as const) {
    const step = verifyStep(true, true, evaluation(s));
    assert.deepEqual(copyProblems(`${step.label} ${step.status}`), []);
    assert.doesNotMatch(`${step.label} ${step.status}`, /chain|arena|wallet/i);
  }
});
