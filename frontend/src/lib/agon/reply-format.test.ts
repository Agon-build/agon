import assert from "node:assert/strict";
import test from "node:test";

import { formatReply, inline, type Block, type Span } from "./reply-format.ts";

const plain = (spans: Span[]) => spans.map((s) => s.text).join("");
const shown = (blocks: Block[]): string => blocks.map((b) => {
  switch (b.kind) {
    case "rule": return "";
    case "code": return b.text;
    case "list": return b.items.map(plain).join("\n");
    case "table": return [b.head, ...b.rows].map((r) => r.map(plain).join(" ")).join("\n");
    default: return plain(b.spans);
  }
}).join("\n");

test("the bread guide from production reads as headings and paragraphs", () => {
  const blocks = formatReply("# Storing Bread\n\n## Store at Room Temperature\n\nFor most breads, the countertop is best.\n\n## Cut-Side Care\n\nStore a loaf cut-side down.");
  assert.deepEqual(blocks.map((b) => b.kind), ["heading", "heading", "text", "heading", "text"]);
  assert.deepEqual(blocks[0], { kind: "heading", level: 1, spans: [{ text: "Storing Bread" }] });
  assert.deepEqual(blocks[1], { kind: "heading", level: 2, spans: [{ text: "Store at Room Temperature" }] });
  assert.ok(!shown(blocks).includes("#"));
});

test("a plain reply stays one block with its line breaks", () => {
  assert.deepEqual(formatReply("Roses are red\nViolets are blue"), [{ kind: "text", spans: [{ text: "Roses are red\nViolets are blue" }] }]);
  assert.deepEqual(formatReply(""), []);
  assert.deepEqual(formatReply("one\r\n\r\ntwo").map((b) => b.kind), ["text", "text"]);
});

test("bold, italic and code are marked, and can sit inside each other", () => {
  assert.deepEqual(inline("Use **a bread box** or `paper` *today*."), [
    { text: "Use " }, { text: "a bread box", bold: true }, { text: " or " }, { text: "paper", code: true }, { text: " " }, { text: "today", italic: true }, { text: "." },
  ]);
  assert.deepEqual(inline("***both***"), [{ text: "both", bold: true, italic: true }]);
  assert.deepEqual(inline("**run `npm i` now**"), [{ text: "run ", bold: true }, { text: "npm i", bold: true, code: true }, { text: " now", bold: true }]);
  assert.deepEqual(inline("`**not bold**`"), [{ text: "**not bold**", code: true }]);
  assert.deepEqual(inline("**重要**です"), [{ text: "重要", bold: true }, { text: "です" }]);
});

test("stars, underscores and hashes that are not formatting are left alone", () => {
  for (const t of ["2*3*4 = 24", "5 * 3 * 2", "2**3**4", "snake_case_name", "__init__", "#hashtag", "C:\\new\\_old", "a * b", "3 > 2", "**", "* *"]) {
    assert.equal(plain(inline(t)), t);
    assert.ok(inline(t).every((s) => !s.bold && !s.italic && !s.code), t);
  }
  assert.deepEqual(formatReply("#hashtag"), [{ kind: "text", spans: [{ text: "#hashtag" }] }]);
  assert.equal(shown(formatReply("## About C#")), "About C#");
  assert.equal(plain(inline("5 \\* 3 and \\_x")), "5 * 3 and _x");
});

test("lists keep their numbers, also when points or blank lines come between them", () => {
  const blocks = formatReply("1. **Slice** the loaf\n   - thick\n   - thin\n2. Freeze it\n\n3. Toast it");
  assert.deepEqual(blocks.map((b) => b.kind === "list" && [b.ordered, b.start, b.depth, b.items.length]), [[true, 1, 0, 1], [false, 1, 1, 2], [true, 2, 0, 2]]);
  assert.deepEqual(blocks[0]!.kind === "list" && blocks[0]!.items[0], [{ text: "Slice", bold: true }, { text: " the loaf" }]);
  const loose = formatReply("- one\n\n- two\n* three\n• four");
  assert.equal(loose.length, 1);
  assert.equal(shown(loose), "one\ntwo\nthree\nfour");
});

test("a line under a list point stays with that point", () => {
  assert.deepEqual(formatReply("- one\n  more of one\n- two"), [{ kind: "list", ordered: false, start: 1, depth: 0, items: [[{ text: "one\nmore of one" }], [{ text: "two" }]] }]);
});

test("a year or a price at the start of a line is not a list", () => {
  assert.equal(formatReply("1994.5 was the score")[0]!.kind, "text");
  assert.equal(formatReply("-5 degrees")[0]!.kind, "text");
  assert.equal(formatReply("**Bold start** of a line")[0]!.kind, "text");
});

test("code keeps every character, also when the reply stopped inside it", () => {
  assert.deepEqual(formatReply("```js\nconst a = 1; // **x**\n\n# no heading\n```\nDone"), [
    { kind: "code", text: "const a = 1; // **x**\n\n# no heading" }, { kind: "text", spans: [{ text: "Done" }] },
  ]);
  assert.deepEqual(formatReply("```\nhalf a line"), [{ kind: "code", text: "half a line" }]);
});

test("tables, quotes and dividers", () => {
  assert.deepEqual(formatReply("| Bread | Days |\n| --- | :-: |\n| **Rye** | 5 |\n| Oat |"), [{
    kind: "table", head: [[{ text: "Bread" }], [{ text: "Days" }]], rows: [[[{ text: "Rye", bold: true }], [{ text: "5" }]], [[{ text: "Oat" }]]],
  }]);
  assert.deepEqual(formatReply("> Bread is life\n> they say\n\n---\n\nEnd").map((b) => b.kind), ["quote", "rule", "text"]);
  assert.equal(formatReply("a | b, no table")[0]!.kind, "text");
});

test("an address is always written out, never hidden behind a label", () => {
  assert.equal(plain(inline("See [your bank](https://claim-usdc.example/x) now")), "See your bank (https://claim-usdc.example/x) now");
  assert.equal(plain(inline("[https://a.example](https://a.example)")), "https://a.example");
  assert.equal(plain(inline("[x](javascript:alert(1))")), "[x](javascript:alert(1))");
});

test("HTML in a reply is text", () => {
  const t = "<script>window.pwned=1</script> <img src=x onerror=\"window.pwned=1\"> <!-- hidden -->";
  assert.equal(shown(formatReply(t)), t);
});

test("a reply that stops inside bold keeps its words", () => {
  assert.equal(shown(formatReply("Keep it dry. **Freeze the lo")), "Keep it dry. **Freeze the lo");
});

test("no letter or number is ever lost, wherever the reply stops", () => {
  const reply = "# Guide\nIntro *soft* and **firm** `x_1`\n\n1. One\n   - sub **a**\n\n   note\n2. Two\n\n| A | B |\n|---|---|\n| c | d | extra |\n\n> quote _it_\n\n```\ncode **k** 9\n```\n---\n[label](https://e.example/p) end \\* 7";
  const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");
  for (let i = 0; i <= reply.length; i++) {
    const part = reply.slice(0, i);
    // List numbers are drawn by the list itself, so they are not part of its text.
    assert.equal(letters(shown(formatReply(part))), letters(part.replace(/^\d+\. /gm, "")), JSON.stringify(part.slice(-30)));
  }
});
