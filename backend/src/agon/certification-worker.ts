import { randomUUID } from "node:crypto";
import { keccak256, stringToHex } from "viem";

import {
  defaultPlaygroundInput,
  runPlaygroundTask,
  type PlaygroundCategory,
  type PlaygroundRun,
} from "./playground.ts";
import type { PlaygroundRunStore } from "./playground-store.ts";
import {
  PlaygroundProviderError,
  type PlaygroundProviderRunner,
} from "./playground-provider.ts";
import {
  AgonEndpointQaError,
  type AgonEndpointQaRunner,
} from "./endpoint-qa.ts";
import { certificationBackoffMs, type AgonCertificationJob } from "./certification.ts";
import { nextAgonLifecycleCheck, type AgonLifecycleCheckResult, type AgonLifecycleTransition } from "./certification-lifecycle.ts";
import { scanAnswer } from "./safety/answer-scan.ts";
import { AgonListingVerificationError, type AgonListingVerifierAdapter } from "./execution/listing-verifier.ts";

export type CertificationWorkerRepository = {
  getAgonCertification(jobId: string): Promise<AgonCertificationJob | null>;
  backfillAgonCertifications?: (limit?: number, now?: Date) => Promise<number>;
  claimAgonCertification(now?: Date): Promise<AgonCertificationJob | null>;
  deferAgonCertification(jobId: string, nextAttemptAt: Date, reason: string): Promise<void>;
  /** Brings the next check forward so a Verified write that never reached the chain is retried soon. */
  retryAgonCertificationVerification?: (jobId: string, at: Date) => Promise<void>;
  /** Stops a job for good: its listing version was replaced, so nothing about it can be written again. */
  retireAgonCertification?: (jobId: string, reason: string) => Promise<void>;
  /** Puts off the next check of an agent Agon is not judging, and clears failures that never reached Arc. */
  pauseAgonCertification?: (jobId: string, nextAttemptAt: Date, reason: string) => Promise<void>;
  completeAgonCertification(jobId: string, result: PlaygroundRun): Promise<void>;
  finalizeAgonCertificationLifecycle(jobId: string, check: AgonLifecycleCheckResult): Promise<AgonLifecycleTransition>;
  recordAgonCertificationVerificationAction(input: {
    jobId: string;
    action: "approve" | "suspend";
    state: "submitted" | "confirmed" | "unknown" | "failed";
    transactionHash?: `0x${string}` | null;
    error?: string | null;
  }): Promise<void>;
  recordAgonEndpointQa?: (input: {
    listingId: bigint;
    agentId: bigint;
    passed: boolean;
    evidenceHash: `0x${string}`;
    evidence: unknown;
  }) => Promise<void>;
  failAgonCertification(jobId: string, errorCode: string, nextAttemptAt: Date | null): Promise<void>;
};

export type CertificationWorkerOptions = {
  repository: CertificationWorkerRepository;
  playgroundStore: PlaygroundRunStore;
  providerRunner: PlaygroundProviderRunner;
  endpointQaRunner?: AgonEndpointQaRunner;
  now?: () => Date;
  providerRetryMs?: number;
  checkIntervalMs?: number;
  warningRetryMs?: number;
  failureThreshold?: number;
  /** A number from 0 to 1 for spreading the next check; Math.random when unset. */
  random?: () => number;
  /**
   * What the safety checks (changed payment terms, an answer that is not clean) do. "enforce"
   * fails the check and pauses the listing at once. "observe", the default, only reports what
   * was found, so the checks can be watched on real listings before they can pause one.
   */
  safetyMode?: "enforce" | "observe";
  /** Told each safety finding, enforced or not. */
  onSafetyFinding?: (input: { listingReference: string; listingVersion: string; reasons: readonly string[]; enforced: boolean }) => void;
  requireEndpointQa?: boolean;
  /** True for a listing Agon hides: its address refuses new calls on purpose, so it is not checked. */
  hidden?: (listingReference: string) => Promise<boolean>;
  alertOperator?: string;
  listingVerifier?: AgonListingVerifierAdapter;
  alert?: (input: {
    operator: string;
    listingReference: string;
    listingVersion: string;
    status: "warning" | "suspended" | "recovered";
    reasons: readonly string[];
    consecutiveFailures: number;
  }) => Promise<void>;
};

export type CertificationWorkerResult = "idle" | "completed" | "deferred" | "failed";

type CertificationAlert = Parameters<NonNullable<CertificationWorkerOptions["alert"]>>[0];

const VERIFICATION_RETRY_MS = 5 * 60_000;

/// One sentence for people: never the raw RPC error, which can carry a private URL or a request body.
function plainVerificationFailure(error: unknown, sent: boolean, action: "approve" | "suspend"): string {
  const what = action === "suspend" ? "the suspension" : "Verified";
  const message = error instanceof Error ? error.message : "";
  const network = /unreachable|RPC|fetch failed|timeout|ECONN|socket|upstream/i.test(message);
  if (sent) return `marketplace_state_write_failed: The ${action === "suspend" ? "suspension" : "Verified record"} was sent to Arc but not yet confirmed. Agon keeps checking it.`;
  return network
    ? `marketplace_state_write_failed: Agon could not reach the Arc network to record ${what}. It retries in 5 minutes.`
    : `marketplace_state_write_failed: Agon could not record ${what} on Arc. It retries in 5 minutes.`;
}

async function sendCertificationAlert(options: CertificationWorkerOptions, input: CertificationAlert): Promise<void> {
  if (!options.alert) return;
  try {
    await options.alert(input);
  } catch (error) {
    console.error("agon certification alert failed", error);
  }
}

function nextRetryAt(job: AgonCertificationJob, now: Date): Date | null {
  return job.attempts < job.maxAttempts
    ? new Date(now.getTime() + certificationBackoffMs(job.attempts))
    : null;
}

function assertCertificationJob(job: AgonCertificationJob): asserts job is AgonCertificationJob & {
  category: PlaygroundCategory;
  taskId: string;
} {
  const supported: Readonly<Record<string, string>> = {
    research: "arc-live-fact",
    analysis: "evidence-under-pressure",
    execution: "transaction-safety",
    development: "selector-guard",
    verification: "manifest-anchor",
    general: "quote-totals",
  };
  if (supported[job.category] !== job.taskId) {
    throw new PlaygroundProviderError("provider_task_unsupported", "This certification task is not available.");
  }
}

const CERTIFICATION_BACKFILL_BATCH_SIZE = 100;

async function backfillCertificationQueue(repository: CertificationWorkerRepository, now: Date): Promise<number> {
  if (!repository.backfillAgonCertifications) return 0;
  let processed = 0;
  for (;;) {
    const batch = await repository.backfillAgonCertifications(CERTIFICATION_BACKFILL_BATCH_SIZE, now);
    if (!Number.isSafeInteger(batch) || batch < 0 || batch > CERTIFICATION_BACKFILL_BATCH_SIZE) {
      throw new Error("certification backfill returned an invalid batch size");
    }
    processed += batch;
    if (batch < CERTIFICATION_BACKFILL_BATCH_SIZE) return processed;
  }
}

/// Writes the approval or suspension a check asked for to Arc, and records what happened. "retired"
/// means the provider replaced this version, so its job has stopped.
async function writeVerificationAction(options: CertificationWorkerOptions, job: AgonCertificationJob, transition: AgonLifecycleTransition, now: Date): Promise<"done" | "retired"> {
  const persisted = await options.repository.getAgonCertification(job.jobId);
  const action = persisted?.verificationAction;
  // A queued suspension is sent only while the agent is failing. Once it passes again, only one
  // that already has a transaction is followed, so its real result is known.
  const stale = action === "suspend" && transition.status !== "suspended" && !persisted?.verificationTransactionHash;
  const shouldWrite = action && !stale && persisted.verificationActionState !== "confirmed" && options.listingVerifier?.enabled;
  try {
    if (shouldWrite && action) {
      const request = {
        listingId: job.listingId,
        agentId: job.agentId,
        listingVersion: job.listingVersion,
        manifestHash: job.manifestHash,
        priorTransactionHash: persisted?.verificationTransactionHash ?? undefined,
        // Only a suspension this cycle wrote itself may be lifted by its own approval.
        liftOwnSuspension: Boolean(persisted?.suspendedByAgonAt),
        onSubmitted: async (transactionHash: `0x${string}`) => options.repository.recordAgonCertificationVerificationAction({
          jobId: job.jobId,
          action,
          state: "submitted",
          transactionHash,
        }),
      };
      const result = action === "approve"
        ? await options.listingVerifier!.verify(request)
        : await options.listingVerifier!.suspend(request);
      await options.repository.recordAgonCertificationVerificationAction({
        jobId: job.jobId,
        action,
        state: "confirmed",
        transactionHash: result.transactionHash,
      });
    }
  } catch (error) {
    if (action) {
      const transactionHash = error instanceof AgonListingVerificationError ? error.transactionHash : null;
      await options.repository.recordAgonCertificationVerificationAction({
        jobId: job.jobId,
        action,
        state: transactionHash || error instanceof AgonListingVerificationError && error.code === "unknown_outcome" ? "unknown" : "failed",
        transactionHash,
        error: error instanceof Error ? error.message : "marketplace state write failed",
      });
    }
    // The provider published a newer version, which has its own job. This one can never be
    // written again, so it stops here instead of re-running its checks every 5 minutes.
    if (error instanceof AgonListingVerificationError && error.code === "superseded") {
      await options.repository.retireAgonCertification?.(job.jobId, "version_superseded");
      console.warn(`[agon-certification] ${job.listingReference} version ${job.listingVersion} was replaced; its job is retired`);
      return "retired";
    }
    // Nothing reached the chain, so the write is safe to try again soon rather than at the next 6-hourly check.
    const sent = error instanceof AgonListingVerificationError && Boolean(error.transactionHash);
    if (!sent) await options.repository.retryAgonCertificationVerification?.(job.jobId, new Date(now.getTime() + VERIFICATION_RETRY_MS));
    console.warn(`[agon-certification] verification write failed for ${job.listingReference}: ${error instanceof Error ? error.message.slice(0, 300) : "unknown"}`);
    await sendCertificationAlert(options, {
      operator: options.alertOperator ?? job.providerSnapshot,
      listingReference: job.listingReference,
      listingVersion: job.listingVersion,
      status: transition.status === "suspended" ? "suspended" : "warning",
      reasons: [plainVerificationFailure(error, sent, action ?? "approve")],
      consecutiveFailures: transition.consecutiveFailures,
    });
  }
  return "done";
}

/// The agent's own address failed: it refused, did not answer, or answered out of form. Any other
/// error can be Agon's own fault, which is never written to Arc against an agent.
const ADDRESS_FAILURES: ReadonlySet<string> = new Set(["provider_failed", "provider_unavailable", "provider_response_invalid", "provider_response_too_large"]);

export async function runAgonCertificationOnce(options: CertificationWorkerOptions): Promise<CertificationWorkerResult> {
  const now = options.now?.() ?? new Date();
  if (!Number.isFinite(now.getTime())) throw new Error("certification worker time is invalid");
  const job = await options.repository.claimAgonCertification(now);
  if (!job) return "idle";
  if (options.hidden && options.repository.pauseAgonCertification) {
    let hidden: boolean;
    try {
      hidden = await options.hidden(job.listingReference);
    } catch {
      await options.repository.deferAgonCertification(job.jobId, new Date(now.getTime() + (options.providerRetryMs ?? 5 * 60_000)), "visibility_unknown");
      return "deferred";
    }
    if (hidden) {
      await options.repository.pauseAgonCertification(job.jobId, new Date(now.getTime() + (options.checkIntervalMs ?? 6 * 60 * 60_000)), "agent_hidden");
      return "deferred";
    }
  }
  let lifecycleFinalized = false;

  try {
    assertCertificationJob(job);
    const provider = {
      agentId: job.agentId,
      serviceKey: job.serviceKey,
      listingReference: job.listingReference,
      listingVersion: job.listingVersion,
      manifestUri: job.manifestUri,
      manifestHash: job.manifestHash,
    };
    if (!options.providerRunner.supports(provider)) {
      const wait = options.providerRetryMs ?? 5 * 60_000;
      await options.repository.deferAgonCertification(job.jobId, new Date(now.getTime() + wait), "provider_not_enabled");
      return "deferred";
    }

    const result = await runPlaygroundTask(
      {
        category: job.category as PlaygroundCategory,
        taskId: job.taskId,
        input: defaultPlaygroundInput(job.taskId),
      },
      {
        actorAddress: job.providerSnapshot,
        requestId: randomUUID(),
        // One run per attempt: reusing a failed run's key returns "already failed" and hides the real error.
        idempotencyKey: `certification-${job.jobId}-${job.checkSequence + 1}-${job.attempts}`,
        scope: { listingReference: job.listingReference, listingVersion: job.listingVersion },
        store: options.playgroundStore,
        execute: (task, input) => options.providerRunner.run({ provider, task, taskInput: input }),
      },
    );
    let endpointQa: { passed: boolean; evidenceHash: `0x${string}`; evidence: unknown } | null = null;
    if (options.endpointQaRunner?.supports(provider) && options.repository.recordAgonEndpointQa) {
      let qa;
      try {
        qa = await options.endpointQaRunner.run({ provider });
      } catch (error) {
        const code = error instanceof AgonEndpointQaError ? error.code : "endpoint_qa_error";
        const evidence = {
          endpointUrl: null,
          endpointStatus: null,
          checkedAt: now.toISOString(),
          checks: { x402_payment: { passed: false, detail: error instanceof Error ? error.message : "endpoint QA failed", header: null } },
          error: code,
        };
        qa = {
          passed: false,
          evidenceHash: keccak256(stringToHex(JSON.stringify(evidence))) as `0x${string}`,
          evidence,
        };
      }
      await options.repository.recordAgonEndpointQa({
        listingId: BigInt(job.listingId),
        agentId: BigInt(job.agentId),
        passed: qa.passed,
        evidenceHash: qa.evidenceHash,
        evidence: qa.evidence,
      });
      endpointQa = qa;
    }
    const reasons: string[] = [];
    // Safety checks come first, so the reason a listing is paused for names them.
    const found: string[] = [];
    const steady = (endpointQa?.evidence as { checks?: { steady_terms?: { passed?: unknown } } } | null | undefined)?.checks?.steady_terms;
    if (steady && steady.passed === false) found.push("terms_changed");
    // The answer is read as data. Text it quotes word for word from the task it was sent is left out.
    if (scanAnswer(result.output, { quoted: result.input }).flagged) found.push("answer_not_clean");
    const enforced = options.safetyMode === "enforce";
    if (found.length > 0) {
      try { options.onSafetyFinding?.({ listingReference: job.listingReference, listingVersion: job.listingVersion, reasons: found, enforced }); } catch { /* a reporting fault never stops a check */ }
    }
    if (enforced) reasons.push(...found);
    const safetyFailure = enforced && found.length > 0;
    if (!result.passed) reasons.push("playground_task_failed");
    if (endpointQa && !endpointQa.passed) reasons.push("endpoint_qa_failed");
    if (options.requireEndpointQa && !endpointQa) reasons.push("endpoint_qa_unavailable");
    const passed = reasons.length === 0;
    const nextCheckAt = nextAgonLifecycleCheck({
      now,
      passed,
      checkIntervalMs: options.checkIntervalMs ?? 6 * 60 * 60_000,
      warningRetryMs: options.warningRetryMs ?? 15 * 60_000,
      random: options.random ?? Math.random,
    });
    const transition = await options.repository.finalizeAgonCertificationLifecycle(job.jobId, {
      checkId: randomUUID(),
      passed,
      reasons,
      playgroundRunId: result.runId,
      score: result.score,
      evidenceRoot: result.evidence.evidenceRoot,
      responseHash: result.evidence.responseHash,
      taskCommitment: result.evidence.taskCommitment,
      validationRequestHash: result.evidence.validationRequestHash,
      evaluatorVersionHash: result.evidence.evaluatorVersionHash,
      providerHost: result.provenance.providerHost,
      endpointQaEvidenceHash: endpointQa?.evidenceHash ?? null,
      checkedAt: now,
      nextCheckAt,
      // Changed payment terms or an answer that is not clean pauses the listing at once; a
      // service that is only failing or unreachable keeps its usual number of chances.
      failureThreshold: safetyFailure ? 1 : options.failureThreshold ?? 3,
    });
    lifecycleFinalized = true;
    if (await writeVerificationAction(options, job, transition, now) === "retired") return "completed";
    if (transition.actions.includes("alert")) {
      await sendCertificationAlert(options, {
        operator: options.alertOperator ?? job.providerSnapshot,
        listingReference: job.listingReference,
        listingVersion: job.listingVersion,
        status: transition.status === "suspended" ? "suspended" : "warning",
        reasons,
        consecutiveFailures: transition.consecutiveFailures,
      });
    } else if (transition.actions.includes("recover")) {
      await sendCertificationAlert(options, {
        operator: options.alertOperator ?? job.providerSnapshot,
        listingReference: job.listingReference,
        listingVersion: job.listingVersion,
        status: "recovered",
        reasons: [],
        consecutiveFailures: 0,
      });
    }
    return "completed";
  } catch (error) {
    if (lifecycleFinalized) {
      console.error("agon certification post-check action failed", error);
      return "completed";
    }
    const errorCode = error instanceof PlaygroundProviderError ? error.code : "certification_worker_error";
    // Agon has no test for what this service does. That is not a failure of the agent, so its job
    // stops here and it stays Listed; a new listing version gets a new job.
    if (errorCode === "no_test_for_service" && options.repository.retireAgonCertification) {
      await options.repository.retireAgonCertification(job.jobId, "category_not_supported");
      return "completed";
    }
    if (errorCode === "certification_worker_error") {
      console.warn(`[agon-certification] ${job.listingReference} v${job.listingVersion} failed: ${error instanceof Error ? error.message.slice(0, 300) : String(error)}`);
    }
    const retryAt = nextRetryAt(job, now);
    if (retryAt) {
      await options.repository.failAgonCertification(job.jobId, errorCode, retryAt);
    } else {
      const nextCheckAt = nextAgonLifecycleCheck({
        now,
        passed: false,
        checkIntervalMs: options.checkIntervalMs ?? 6 * 60 * 60_000,
        warningRetryMs: options.warningRetryMs ?? 15 * 60_000,
      });
      const transition = await options.repository.finalizeAgonCertificationLifecycle(job.jobId, {
        checkId: randomUUID(),
        passed: false,
        reasons: [errorCode],
        playgroundRunId: null,
        score: null,
        evidenceRoot: null,
        responseHash: null,
        taskCommitment: null,
        validationRequestHash: null,
        evaluatorVersionHash: null,
        providerHost: null,
        endpointQaEvidenceHash: null,
        checkedAt: now,
        nextCheckAt,
        failureThreshold: options.failureThreshold ?? 3,
      });
      await sendCertificationAlert(options, {
        operator: options.alertOperator ?? job.providerSnapshot,
        listingReference: job.listingReference,
        listingVersion: job.listingVersion,
        status: transition.status === "suspended" ? "suspended" : "warning",
        reasons: [errorCode],
        consecutiveFailures: transition.consecutiveFailures,
      });
      if (transition.status === "suspended" && ADDRESS_FAILURES.has(errorCode)) await writeVerificationAction(options, job, transition, now);
    }
    return "failed";
  }
}

export async function agonCertificationWorkerLoop(
  options: CertificationWorkerOptions,
  config: { pollMs?: number; once?: boolean } = {},
): Promise<void> {
  const pollMs = config.pollMs ?? 5_000;
  if (!Number.isInteger(pollMs) || pollMs < 100) throw new Error("certification worker poll must be at least 100ms");
  let consecutiveFailures = 0;
  let backfillCompleted = false;
  for (;;) {
    let result: CertificationWorkerResult;
    try {
      if (!backfillCompleted) {
        const processed = await backfillCertificationQueue(options.repository, options.now?.() ?? new Date());
        backfillCompleted = true;
        if (processed > 0) console.log(`agon certification backfill processed ${processed} listing version(s)`);
      }
      result = await runAgonCertificationOnce(options);
      consecutiveFailures = 0;
    } catch (error) {
      consecutiveFailures += 1;
      console.error("agon certification worker error", error);
      if (config.once) throw error;
      const backoff = Math.min(60_000, pollMs * 2 ** Math.min(consecutiveFailures - 1, 6));
      await new Promise((resolve) => setTimeout(resolve, backoff));
      continue;
    }
    if (config.once) return;
    if (result === "idle") await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}
