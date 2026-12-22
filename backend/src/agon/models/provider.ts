/// One direct call to Anthropic for a paid reply. It signs in with the server's
/// workload identity, never a stored key, and has no retry, no model map and no
/// other provider: the buyer was promised this one.

import Anthropic from "@anthropic-ai/sdk";

import { passFetch, passKeeper, stsNote, type NoteSource, type PassSettings } from "../../runners/llm/anthropic-pass.ts";

export const PROVIDER_TIMEOUT_MS = 90_000;

export type ProviderResult =
  | { kind: "answer"; text: string; stopReason: string | null; inputTokens: number; outputTokens: number; requestId: string | null }
  /** `billed` says whether Anthropic may have charged Agon. `detail` never carries any text. */
  | { kind: "error"; billed: "no" | "unknown"; detail: string };

export interface ModelProvider {
  /** Anthropic's own count, which it calls an estimate. It sends the text to Anthropic. */
  count(i: { model: string; text: string }): Promise<number>;
  run(i: { model: string; text: string; maxTokens: number }): Promise<ProviderResult>;
}

const tokens = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null);

export function createAnthropicProvider(i: { pass: PassSettings; region: string; fetch?: typeof fetch; note?: NoteSource }): ModelProvider {
  const send = i.fetch ?? fetch;
  const keeper = passKeeper(i.pass, { note: i.note ?? stsNote(i.region), fetch: send });
  // The SDK wants some credential before it sends; passFetch puts the live pass
  // in its place. The address is fixed so a setting cannot redirect the text.
  const client = new Anthropic({
    apiKey: null, authToken: "pass", baseURL: "https://api.anthropic.com", fetch: passFetch(keeper, send) as never, maxRetries: 0, timeout: PROVIDER_TIMEOUT_MS,
  });
  const shared = (model: string, text: string) => ({ model, thinking: { type: "disabled" as const }, messages: [{ role: "user" as const, content: text }] });

  return {
    async count({ model, text }) {
      let counted: unknown;
      try {
        counted = (await client.messages.countTokens(shared(model, text), { timeout: 15_000 })).input_tokens;
      } catch (e) {
        throw new Error(`token count failed: ${describe(e)}`);
      }
      const n = tokens(counted);
      if (n === null) throw new Error("token count failed: no number");
      return n;
    },

    async run({ model, text, maxTokens }) {
      try {
        // "global" is Anthropic's standard price; a workspace default of "us" would cost 1.1 times the rate card.
        const body = { ...shared(model, text), max_tokens: maxTokens, inference_geo: "global" };
        const { data, request_id } = await client.messages.create(body).withResponse();
        const usage = (data.usage ?? {}) as unknown as Record<string, unknown>;
        const input = tokens(usage.input_tokens);
        const output = tokens(usage.output_tokens);
        if (input === null || output === null) return { kind: "error", billed: "unknown", detail: "no usage in the answer" };
        return {
          kind: "answer",
          text: (data.content ?? []).map((b) => (b.type === "text" ? b.text : "")).join(""),
          stopReason: data.stop_reason ?? null,
          inputTokens: input + (tokens(usage.cache_creation_input_tokens) ?? 0) + (tokens(usage.cache_read_input_tokens) ?? 0),
          outputTokens: output,
          requestId: request_id ?? null,
        };
      } catch (e) {
        const status = (e as { status?: number }).status;
        return { kind: "error", billed: typeof status === "number" && status >= 400 && status < 500 ? "no" : "unknown", detail: describe(e) };
      }
    },
  };
}

/// A status or an error name. Messages are left out because Anthropic may quote the request in them.
function describe(e: unknown): string {
  const status = (e as { status?: number }).status;
  return typeof status === "number" ? `http_${status}` : e instanceof Error ? e.name : "error";
}
