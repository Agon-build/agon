import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { copyProblems } from "./docs-content.ts";
import { LEGAL_LINKS, LEGAL_PAGES, LEGAL_UPDATED } from "./legal.ts";
import { isAgonPublicRoute, isAgonRoute } from "./routes.ts";

const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const texts = (key: keyof typeof LEGAL_PAGES) => { const p = LEGAL_PAGES[key]; return [p.title, p.subtitle, p.description, ...p.sections.flatMap((s) => [s.title, ...s.body.flatMap((b) => [b.name, b.text])])]; };

test("terms, refunds and acceptable use each have a page anyone can open", () => {
  assert.deepEqual(Object.keys(LEGAL_PAGES), ["terms", "refunds", "acceptable-use"]);
  for (const key of Object.keys(LEGAL_PAGES)) {
    assert.ok(isAgonRoute(`/${key}`) && isAgonPublicRoute(`/${key}`), key);
    assert.match(read(`app/${key}/page.tsx`), new RegExp(`LEGAL_PAGES\\["?${key}"?\\]|LEGAL_PAGES\\.${key}\\b`), key);
  }
  assert.match(LEGAL_UPDATED, /^\d{1,2} [A-Z][a-z]+ 20\d\d$/);
});

test("every line follows the copy rules and needs no knowledge of crypto", () => {
  for (const key of Object.keys(LEGAL_PAGES) as (keyof typeof LEGAL_PAGES)[]) for (const text of texts(key)) {
    assert.deepEqual(copyProblems(text), [], text);
    assert.doesNotMatch(text, /\b(x402|ERC-?\d+|on-?chain|blockchain|gas|mainnet|testnet)\b/i, text);
  }
});

test("the refund page says what the code does: money back from agents on Agon, not from outside services", () => {
  const all = texts("refunds").join(" ");
  assert.match(all, /automatically/i);
  assert.match(all, /outside service/i);
  assert.match(all, /cannot (return|refund)/i);
  assert.match(all, /fee only/i);
  assert.doesNotMatch(all, /always refunded|guarantee/i);
});

test("acceptable use names each kind of request Agon refuses, and the terms point to it", () => {
  const all = texts("acceptable-use").join(" ");
  for (const word of [/weapons/i, /children/i, /hack|break into/i, /fraud|scam/i, /sexual/i, /violence|harm/i, /private|personal/i, /fake reviews|deceive/i]) assert.match(all, word);
  assert.match(texts("terms").join(" "), /acceptable use/i);
  assert.match(texts("terms").join(" "), /18/);
});

test("the footers link the pages, and a refused request links acceptable use", () => {
  assert.deepEqual(LEGAL_LINKS.map((l) => l.href), ["/terms", "/refunds", "/acceptable-use", "/privacy"]);
  for (const f of ["components/landing/WelcomeStory.tsx", "components/stage/StageShell.tsx"]) assert.match(read(f), /LEGAL_LINKS/, f);
  assert.match(read("components/stage/HireClient.tsx"), /href="\/acceptable-use"/);
});
