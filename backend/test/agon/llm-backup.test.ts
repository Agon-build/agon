import assert from "node:assert/strict";
import test from "node:test";

import { bedrockBackupFor, withBackup } from "../../src/runners/llm/backup.ts";
import { bedrockCostUsd, modelFamily } from "../../src/runners/llm/bedrock.ts";

const NOVA = "global.amazon.nova-2-lite-v1:0";
const result = (model: string) => ({ text: "ok", inputTokens: 10, outputTokens: 2, costUsd: 0, latencyMs: 1, model });

test("the default backup id is a Bedrock profile with its own price", () => {
  assert.equal(modelFamily(NOVA), "bedrock");
  const cost = bedrockCostUsd(NOVA, 1_000_000, 1_000_000);
  assert.ok(Math.abs(cost - 2.8) < 1e-9, `${cost}`);
});

test("a call gets the backup model only when one is set, is a Bedrock id, and the call needs no server tools", () => {
  assert.equal(bedrockBackupFor({}, NOVA), NOVA);
  assert.equal(bedrockBackupFor({ tools: [] }, ` ${NOVA} `), NOVA);
  assert.equal(bedrockBackupFor({}, ""), null);
  assert.equal(bedrockBackupFor({}, undefined), null);
  // A bare Claude id or an OpenRouter slug is not a Bedrock model, so it is never used as the backup.
  assert.equal(bedrockBackupFor({}, "claude-haiku-5-5"), null);
  assert.equal(bedrockBackupFor({}, "meta-llama/llama-3.3-70b-instruct"), null);
  assert.equal(bedrockBackupFor({ tools: [{ type: "web_search_20250305", name: "web_search" }] }, NOVA), null);
});

test("the backup is not called while the primary answers", async () => {
  let backupCalls = 0;
  const out = await withBackup({
    primary: async () => result("claude-sonnet-5-5"),
    backup: async () => { backupCalls += 1; return result(NOVA); },
  });
  assert.equal(out.model, "claude-sonnet-5-5");
  assert.equal(backupCalls, 0);
});

test("when the primary fails the backup answers, and the result names the backup model", async () => {
  const seen: string[] = [];
  const out = await withBackup({
    primary: async () => { throw new Error("400 credit balance is too low"); },
    backup: async () => result(NOVA),
    onFallback: (error) => seen.push((error as Error).message),
  });
  assert.equal(out.model, NOVA);
  assert.deepEqual(seen, ["400 credit balance is too low"]);
});

test("with no backup the primary's own error is thrown", async () => {
  await assert.rejects(withBackup({ primary: async () => { throw new Error("ANTHROPIC_API_KEY is not set"); }, backup: null }), /ANTHROPIC_API_KEY is not set/);
});

test("when both fail the error carries both reasons", async () => {
  await assert.rejects(
    withBackup({
      primary: async () => { throw new Error("llm anthropic unavailable (breaker open)"); },
      backup: async () => { throw new Error("bedrock global.amazon.nova-2-lite-v1:0: timed out after 60000 ms"); },
    }),
    /anthropic unavailable \(breaker open\); backup failed: bedrock global\.amazon\.nova-2-lite-v1:0: timed out/,
  );
});
