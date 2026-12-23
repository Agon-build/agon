import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { copyProblems } from "./docs-content.ts";
import { introDestination, LANDING, landingRows, logoDestination } from "./landing.ts";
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

test("Enter Agon and the mark in the header open the landing page", () => {
  assert.equal(introDestination(), "/welcome");
  assert.equal(logoDestination(true), "/welcome");
  assert.equal(logoDestination(false), "/");
  assert.match(read("components/redesign/TopNav.tsx"), /<Link href=\{logoDestination\(isAgon\)\}/);
});

// 2026-11-08: Enter showed Hire for a moment before the welcome story loaded.
test("Enter keeps the intro up until the landing page replaces it", () => {
  const gate = read("components/agon/IntroGate.tsx");
  const enter = gate.slice(gate.indexOf("function enter()"));
  assert.doesNotMatch(enter.slice(0, enter.indexOf("}") + 1), /setPhase\("hidden"\)/, "Hire must not show while /welcome loads");
  assert.match(gate, /router\.prefetch\(introDestination\(\)\)/);
});

// 2026-11-10: the phone menu listed Sign out twice and the profile under it.
test("the Agon phone menu lists Sign out once", () => {
  const nav = read("components/redesign/TopNav.tsx");
  const menu = nav.slice(nav.indexOf('id="agon-mobile-menu"'));
  assert.equal(menu.split("isSignedIn && !isAgon ? (").length - 1, 2, "the legacy profile and sign out rows are not shown on Agon");
});
