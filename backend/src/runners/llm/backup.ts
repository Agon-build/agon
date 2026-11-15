import { modelFamily } from "./bedrock.ts";
import type { CallParams, CallResult } from "./client.js";

/// The Anthropic API serves every bare claude-* call. When it cannot (no credit,
/// an outage, no key), one Bedrock model answers in its place, set by
/// LLM_BEDROCK_BACKUP_MODEL. The default is Amazon Nova 2 Lite: the production
/// AWS account may call it, and may not call Claude on Bedrock (checked from the
/// server on 15 Nov 2026).

/// The backup model for a call, or null when there is none: the setting is empty
/// or is not a Bedrock profile id, or the call needs server tools, which the
/// Bedrock path does not run.
export function bedrockBackupFor(params: Pick<CallParams, "tools">, configured: string | undefined): string | null {
  const id = configured?.trim();
  if (!id || modelFamily(id) !== "bedrock") return null;
  if (params.tools && params.tools.length > 0) return null;
  return id;
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/// Runs the primary call, and the backup only after the primary failed. When both
/// fail the error names both reasons, so the log shows why the first one was left.
export async function withBackup(opts: {
  primary: () => Promise<CallResult>;
  backup: (() => Promise<CallResult>) | null;
  onFallback?: (error: unknown) => void;
}): Promise<CallResult> {
  try {
    return await opts.primary();
  } catch (error) {
    if (!opts.backup) throw error;
    opts.onFallback?.(error);
    try {
      return await opts.backup();
    } catch (backupError) {
      throw new Error(`${reason(error)}; backup failed: ${reason(backupError)}`);
    }
  }
}
