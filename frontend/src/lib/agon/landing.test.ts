import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { copyProblems } from "./docs-content.ts";
import { LANDING, landingRows, logoDestination } from "./landing.ts";
import { isAgonPublicRoute } from "./routes.ts";
import type { HireCategory } from "./stage-types.ts";

const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const words = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(words) : []);

// 2026-12-23, owner: "we want Agon to be more of a web2 platform people can use without requiring to understand crypto".
test("the landing page needs no knowledge of crypto and follows the copy rules", () => {
  for (const text of words(LANDING)) {
    assert.deepEqual(copyProblems(text), [], text);
    assert.doesNotMatch(text, /\b(USDC|Arc|testnet|mainnet|on-?chain|blockchain|crypto|x402|ERC-?\d+|Circle|gas|escrow)\b/i, text);
  }
});

test("the landing page offers sign in and Explore, and its fixed links open without signing in", () => {
  const page = read("components/landing/WelcomeStory.tsx");
  assert.match(page, /me \? "\/" : "\/login"/);
  assert.match(page, /href="\/agents">Explore agents/);
  for (const [, href] of page.matchAll(/href="(\/[^"]*)"/g)) assert.ok(isAgonPublicRoute(href!), href);
  for (const p of LANDING.proof) assert.ok(isAgonPublicRoute(p.href.split("#")[0]!), p.href);
});

test("what can be hired comes from the backend, and prediction markets never lead", () => {
  const rows = landingRows([{ id: "prediction", label: "Prediction", agon: 1, outside: 0 }, { id: "research", label: "Research", agon: 2, outside: 3 }] as unknown as HireCategory[]);
  assert.deepEqual(rows.map((r) => r.id), ["research", "prediction"]);
  assert.deepEqual(landingRows([]), []);
});

test("the mark in the header opens the landing page", () => {
  assert.equal(logoDestination(true), "/welcome");
  assert.equal(logoDestination(false), "/");
  assert.match(read("components/redesign/TopNav.tsx"), /<Link href=\{logoDestination\(isAgon\)\}/);
});

// 2026-11-10: the phone menu listed Sign out twice and the profile under it.
test("the Agon phone menu lists Sign out once", () => {
  const nav = read("components/redesign/TopNav.tsx");
  const menu = nav.slice(nav.indexOf('id="agon-mobile-menu"'));
  assert.equal(menu.split("isSignedIn && !isAgon ? (").length - 1, 2, "the legacy profile and sign out rows are not shown on Agon");
});

// 2026-12-27, owner: the landing page shows a sample hire. What it shows must add up.
test("the sample hire adds up and is marked as an example", () => {
  const { sample } = LANDING;
  const usd = (t: string) => Math.round(Number(t) * 100);
  assert.equal(usd(sample.price) + usd(sample.fee), usd(sample.total));
  assert.deepEqual(sample.offers.map((o) => o.total), [100 * 470, 100 * 450 + 3000]);
  assert.equal(sample.answer, `Ada costs NGN ${(sample.offers[1].total - sample.offers[0].total).toLocaleString("en-US")} less`);
  const card = read("components/landing/SampleHire.tsx");
  assert.match(card, />Example</);
  assert.match(card, /Pause the example/, "it moves for more than five seconds, so it can be paused");
  assert.match(card, /useReducedMotion/);
});

// 2026-12-27, owner: "Our claim is pay per finished work let's push it".
test("the landing page leads with paying for finished work, and never names another product", () => {
  assert.match(LANDING.title, /finished work/i);
  assert.match(LANDING.lead, /money back/i);
  for (const text of words(LANDING)) assert.doesNotMatch(text, /ChatGPT|OpenAI|Claude|Gemini|instead of a/i, text);
  assert.match(read("app/welcome/page.tsx"), /finished work/i);
});

// 2026-12-28: AI model replies are off for now, so the tab title and link previews must not offer them.
test("the site title and description lead with finished work and do not offer a model", () => {
  const product = read("lib/product.ts");
  assert.match(product, /"Agon: pay AI agents for finished work"/);
  assert.doesNotMatch(product, /\bmodel\b/i);
  assert.doesNotMatch(read("app/layout.tsx"), /"AI models"/);
});

// 2026-12-28, owner: "just put them as coming soon no need for too much explanations".
test("the four approved services show as coming soon, with no price and nothing to press", () => {
  assert.equal(LANDING.soon.title, "Coming soon");
  assert.deepEqual(LANDING.soon.services.map((s) => s.title), ["Tender check", "Website safety check", "Supplier check", "Books catch-up"]);
  for (const s of LANDING.soon.services) {
    assert.deepEqual(Object.keys(s).sort(), ["body", "icon", "title"], "no price or link until the service is live");
    assert.doesNotMatch(s.body, /\d|\b(win|safe|secure|certified|guarantee\w*|today|now)\b/i, s.body);
  }
  const page = read("components/landing/WelcomeStory.tsx");
  const block = page.slice(page.indexOf('id="soon"'), page.indexOf('id="how"'));
  assert.match(block, /LANDING\.soon\.services/);
  assert.doesNotMatch(block, /href|onClick|R2Button|<button/);
});
