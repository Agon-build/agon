import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { fieldLabel, fieldValue, isData, splitLead } from "./answer-r2.ts";

test("the answer field leads and the rest keep their order", () => {
  const rows = [{ label: "agent", value: "Ledger" }, { label: "answer", value: "12 transactions" }, { label: "source", value: "Arc" }];
  assert.deepEqual(splitLead(rows), { lead: "12 transactions", rest: [rows[0], rows[2]] });
  assert.equal(splitLead([{ label: "answer", value: "" }, { label: "summary", value: "Short" }]).lead, "Short");
});

test("no field is dropped when the answer is missing, long or structured", () => {
  for (const value of ["x".repeat(281), '{"a":1}', "[1,2]"]) assert.deepEqual(splitLead([{ label: "answer", value }]), { lead: null, rest: [{ label: "answer", value }] });
  assert.equal(splitLead([{ label: "symbol", value: "AAPL" }]).rest.length, 1);
});

test("field names read as words", () => {
  assert.deepEqual(["readAt", "read_at", "symbol", "priceUSD", "USD", "block-number"].map(fieldLabel), ["Read at", "Read at", "Symbol", "Price USD", "USD", "Block number"]);
});

test("only https links become links; times and data are recognised", () => {
  assert.deepEqual(fieldValue("https://www.example.com/a/b?x=1"), { kind: "link", url: "https://www.example.com/a/b?x=1", text: "example.com/a/b" });
  assert.equal(fieldValue("javascript:alert(1)").kind, "text");
  assert.equal(fieldValue("http://example.com").kind, "text");
  assert.equal(fieldValue("https://a.example and more").kind, "text");
  assert.deepEqual(fieldValue("2026-12-20T09:41:07.000Z"), { kind: "text", text: "20 Dec 2026, 09:41 UTC" });
  assert.deepEqual(fieldValue("2026-12-20"), { kind: "text", text: "2026-12-20" });
  assert.equal(fieldValue("[250,260]").kind, "data");
  assert.equal(isData("[see note] read this"), false);
});

test("every answer card is in the new look", () => {
  for (const f of ["AnswerCards", "ProbabilityDuel", "RunView"]) {
    const src = readFileSync(new URL(`../../components/stage/${f}.tsx`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /hairline|text-ink-[23]|bg-canvas-2|tracking-\[0\.1/, `${f} still uses the old look`);
  }
});
