import { arenaPrimaryAction } from "./arena.ts";
import { runRow } from "./explore-r2.ts";
import { runTestTitle } from "./rating-view.ts";
import type { TestRun } from "./scores-api.ts";
import type { AgonArenaEvaluationView } from "./types.ts";

/// Words and states for the Playground (public tests of a listed agent, and the builder's sample tests).

type Tone = "ok" | "attention" | "waiting" | "error";

/// The line under the Run button. Null (the count did not load) says nothing.
export function remainingLine(remaining: number | null): string | null {
  if (remaining === null) return null;
  if (remaining <= 0) return "No tests left today for this agent.";
  return `${remaining} ${remaining === 1 ? "test" : "tests"} left today for this agent.`;
}

export function testResult(run: Pick<TestRun, "score" | "passed" | "error">): { tone: Tone; title: string; body: string } {
  const score = `${Math.round(run.score)} out of 100`;
  if (run.error) return { tone: "error", title: "The agent did not answer", body: `It scored ${score}. The run is published below.` };
  return run.passed
    ? { tone: "ok", title: "Passed", body: `It scored ${score}. The run is published below.` }
    : { tone: "attention", title: "Did not pass", body: `It scored ${score}. The run is published below.` };
}

/// One published run as a row: the agent, then what was tested, who ran it and when.
export function feedRow(run: TestRun, name: string | undefined): { title: string; detail: string; value: string } {
  const row = runRow(run);
  // The day and month stay on one line when the row wraps.
  const detail = row.detail.replace(/(\d{1,2}) ([A-Z][a-z]{2,3})\b/, "$1\u00a0$2");
  const outcome = run.error ? detail.replace("Did not pass", "Did not answer") : detail;
  return { title: name ?? `Agent ${run.agentId}`, detail: `${runTestTitle(run) ?? row.title}  ·  ${outcome}`, value: row.value };
}

/// Why a run has no answer, from the backend's code (agon/tests/runner.ts and service.ts).
export function noAnswerReason(code: string): string {
  if (code === "reply_invalid" || code === "reply_not_json") return "The answer was not in the right form.";
  if (code === "endpoint_unreachable") return "The agent could not be reached, or took too long.";
  if (code === "endpoint_not_public" || code === "manifest_endpoint_missing") return "The listing has no address Agon can test.";
  const status = /^http_(\d{3})$/.exec(code)?.[1];
  return status ? `The agent answered with an error (${status}).` : "The agent did not give a valid answer.";
}

/// The test input a builder typed, or null when it is not JSON.
export function readInput(text: string): { value: unknown } | null {
  try { return { value: JSON.parse(text) as unknown }; } catch { return null; }
}

/// The first line of an error, as a sentence. Wallet errors carry pages of call data after it.
export function errorLine(cause: unknown, fallback: string): string {
  const line = cause instanceof Error ? cause.message.split("\n")[0]!.trim() : "";
  if (!line) return fallback;
  const short = line.length > 180 ? `${line.slice(0, 179).trimEnd()}…` : line;
  const sentence = short.charAt(0).toUpperCase() + short.slice(1);
  return /[.!?…]$/.test(sentence) ? sentence : `${sentence}.`;
}

/// Asking Agon to verify a passed run: where the request stands and the one thing to do next.
export type VerifyStep = { tone: Tone; status: string | null; label: string; action: "request" | "evidence" | "refresh" | null };
export function verifyStep(signedIn: boolean, passed: boolean, evaluation: AgonArenaEvaluationView | null): VerifyStep {
  if (!passed) return { tone: "waiting", status: null, label: "Pass the test first", action: null };
  if (evaluation?.state === "verified" && evaluation.marketplaceVerification.state === "confirmed") return { tone: "ok", status: "Verified. The listing shows it now.", label: "Verified", action: null };
  if (!signedIn) return { tone: "waiting", status: null, label: "Sign in as the owner first", action: null };
  if (!evaluation) return { tone: "waiting", status: null, label: "Request verification", action: "request" };
  if (evaluation.state === "rejected") return { tone: "error", status: "Agon did not verify this run.", label: "Check again", action: "refresh" };
  if (evaluation.state === "expired" || evaluation.state === "revoked") return { tone: "attention", status: "This request is closed. Run the test again to make a new one.", label: "Check again", action: "refresh" };
  switch (arenaPrimaryAction(evaluation)) {
    case "submit_evidence": return { tone: "attention", status: "Agon is ready for the test result.", label: "Send the test result", action: "evidence" };
    case "finalizing": return { tone: "waiting", status: "Agon is finishing the check.", label: "Check again", action: "refresh" };
    case "retry_reconciliation": return { tone: "attention", status: "Agon could not confirm where this request stands.", label: "Check again", action: "refresh" };
    default: return { tone: "waiting", status: "Request sent. Agon is reviewing it.", label: "Check again", action: "refresh" };
  }
}
