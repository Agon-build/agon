import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";

import { INTRO_OPEN_AT_MS, INTRO_PART_MS, introBootScript, introPlays, markEntered, readEntered } from "./intro.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

// 2026-12-27, owner: the opening plays before the landing page, without the product cards.
test("the opening plays once in a browser session, before the landing page", () => {
  assert.equal(introPlays({ entered: false, forced: false }), true, "a first visit sees it");
  assert.equal(introPlays({ entered: true, forced: false }), false, "a reload or a return does not");
  assert.equal(introPlays({ entered: true, forced: true }), true, "?intro=1 plays it again");
  assert.match(read("components/landing/WelcomeStory.tsx"), /<AgonIntro onOpen=/);
  for (const page of ["app/page.tsx", "app/developers/page.tsx"]) assert.doesNotMatch(read(page), /Intro/, "it never covers Home or a paid job");
});

test("the opening is only the animation: no cards, no button and no words to read", () => {
  const intro = read("components/agon/AgonIntro.tsx");
  assert.doesNotMatch(intro, /<button|<section|<p\b|INTRO_CARDS/);
  assert.match(intro, /aria-hidden className="agon-intro"/);
});

// Two parts with one key left the first title on the page beside the new one.
test("the title and the sample hire start again under their own keys", () => {
  const keys = [...read("components/landing/WelcomeStory.tsx").matchAll(/key=\{(`[^`]*\$\{scene\}`|scene)\}/g)].map((m) => m[1]);
  assert.equal(keys.length, 2);
  assert.equal(new Set(keys).size, 2);
});

test("the opening keeps the same times in the script and the stylesheet, under five seconds", () => {
  const css = read("app/globals.css");
  assert.ok(css.includes(`--intro-open: ${INTRO_OPEN_AT_MS}ms;`));
  assert.ok(css.includes(`--intro-part: ${INTRO_PART_MS}ms;`));
  assert.ok(INTRO_OPEN_AT_MS + INTRO_PART_MS < 5000);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.agon-intro \{ display: none; \}/);
  assert.match(css, /html\[data-agon-entered\] \.agon-intro \{ display: none; \}/);
});

test("the head script hides an opening already seen before the first paint", () => {
  const run = (stored: string | null, search: string) => {
    const set: string[] = [];
    runInNewContext(introBootScript(), { window: { sessionStorage: { getItem: () => stored }, location: { search } }, document: { documentElement: { setAttribute: (k: string) => { set.push(k); } } } });
    return set.length > 0;
  };
  assert.equal(run(null, ""), false);
  assert.equal(run("1", ""), true);
  assert.equal(run("1", "?intro=1"), false);
  assert.match(read("components/ThemeScript.tsx"), /introBootScript\(\)/);
});

test("having entered Agon is remembered for the browser session, through a reload", () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
  assert.equal(readEntered(store), false);
  markEntered(store);
  assert.equal(readEntered(store), true, "a reload reads it back from the session");
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.doesNotThrow(() => markEntered(blocked));
  assert.equal(readEntered(blocked), false, "storage that cannot be read means not entered");
});

test("any Agon page counts as having entered, through the shared header", () => {
  assert.ok(read("components/landing/WelcomeStory.tsx").includes("<AppHeader />"));
  assert.ok(read("components/redesign/TopNav.tsx").includes("markEntered()"));
});
