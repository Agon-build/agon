import assert from "node:assert/strict";
import test from "node:test";

import { createAnthropicProvider } from "../../src/agon/models/provider.ts";

Object.assign(process.env, {
  ANTHROPIC_API_KEY: "sk-must-not-be-used", ANTHROPIC_AUTH_TOKEN: "must-not-be-used", ANTHROPIC_BASE_URL: "https://elsewhere.example",
  LLM_MODEL_MAP: '{"claude-haiku-5-5":"other"}', LLM_FALLBACK_MODEL: "other", LLM_BEDROCK_BACKUP_MODEL: "global.amazon.nova-2-lite-v1:0",
});
const TEXT = "Héllo 👋\n\nمرحبا  two spaces";
const answer = (over: object = {}) => ({
  id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: "Hello " }, { type: "text", text: "there" }],
  stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 200, output_tokens: 120 }, ...over,
});

function setup(reply: (path: string) => Response | Error) {
  const calls: { url: string; headers: Headers; body: any }[] = [];
  const provider = createAnthropicProvider({
    pass: { ruleId: "rule", organizationId: "org" }, region: "ca-central-1", note: async () => "note",
    fetch: (async (url: any, init?: RequestInit) => {
      const href = String(url);
      if (href.endsWith("/v1/oauth/token")) return Response.json({ access_token: "the-pass", expires_in: 900 });
      calls.push({ url: href, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      const r = reply(new URL(href).pathname);
      if (r instanceof Error) throw r;
      return r;
    }) as typeof fetch,
  });
  return { provider, calls };
}
const run = (p: ReturnType<typeof setup>) => p.provider.run({ model: "claude-haiku-5-5", text: TEXT, maxTokens: 300 });

test("sends the buyer's exact text once, thinking off, standard region, with the pass", async () => {
  const s = setup(() => Response.json(answer(), { headers: { "request-id": "req_9" } }));
  assert.deepEqual(await run(s), { kind: "answer", text: "Hello there", stopReason: "end_turn", inputTokens: 200, outputTokens: 120, requestId: "req_9" });
  assert.equal(s.calls.length, 1);
  const c = s.calls[0]!;
  assert.equal(c.url, "https://api.anthropic.com/v1/messages");
  assert.deepEqual(c.body, { model: "claude-haiku-5-5", max_tokens: 300, thinking: { type: "disabled" }, inference_geo: "global", messages: [{ role: "user", content: TEXT }] });
  assert.equal(c.headers.get("authorization"), "Bearer the-pass");
  assert.equal(c.headers.get("x-api-key"), null);
});

test("counts the same text", async () => {
  const s = setup(() => Response.json({ input_tokens: 42 }));
  assert.equal(await s.provider.count({ model: "claude-haiku-5-5", text: TEXT }), 42);
  assert.equal(s.calls[0]!.url, "https://api.anthropic.com/v1/messages/count_tokens");
  assert.deepEqual(s.calls[0]!.body, { model: "claude-haiku-5-5", thinking: { type: "disabled" }, messages: [{ role: "user", content: TEXT }] });
  await assert.rejects(setup(() => Response.json({}, { status: 500 })).provider.count({ model: "m", text: "t" }));
  await assert.rejects(setup(() => Response.json({})).provider.count({ model: "m", text: "t" }), "a count that is not a number is not zero");
});

test("a failure is one call, never a retry or another provider", async () => {
  const cases: [Response | Error, "no" | "unknown"][] = [
    [Response.json({ type: "error", error: { type: "invalid_request_error", message: `bad: ${TEXT}` } }, { status: 400 }), "no"],
    [Response.json({}, { status: 429 }), "no"],
    [Response.json({}, { status: 500 }), "unknown"],
    [Response.json({}, { status: 529 }), "unknown"],
    [new Error("socket hang up"), "unknown"],
  ];
  for (const [reply, billed] of cases) {
    const s = setup(() => reply);
    const out = await run(s);
    assert.equal(out.kind, "error");
    assert.equal(out.kind === "error" && out.billed, billed);
    assert.equal(s.calls.length, 1);
    assert.ok(!JSON.stringify(out).includes("مرحبا"), "the text never leaks into an error");
  }
});

test("reads refusals, cache tokens and missing usage", async () => {
  const refused = await run(setup(() => Response.json(answer({ stop_reason: "refusal", content: [] }))));
  assert.deepEqual(refused.kind === "answer" && [refused.stopReason, refused.text], ["refusal", ""]);
  const cached = await run(setup(() => Response.json(answer({ usage: { input_tokens: 5, cache_creation_input_tokens: 7, cache_read_input_tokens: 11, output_tokens: 1 } }))));
  assert.equal(cached.kind === "answer" && cached.inputTokens, 23);
  const blind = await run(setup(() => Response.json(answer({ usage: undefined }))));
  assert.deepEqual(blind.kind === "error" && blind.billed, "unknown", "a reply with no usage cannot be priced");
});
