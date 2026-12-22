import assert from "node:assert/strict";
import test from "node:test";

import { AGON_NAV, navFor } from "./nav.ts";
import { isAgonPublicRoute, isAgonRoute, isLegacyArcRunRoute, signedOutDestination } from "./routes.ts";

test("legacy ArcRun routes stay outside Agon route family", () => {
  assert.equal(isLegacyArcRunRoute("/app"), true);
  assert.equal(isLegacyArcRunRoute("/contests/42"), true);
  assert.equal(isLegacyArcRunRoute("/bridge"), true);
  assert.equal(isLegacyArcRunRoute("/market"), false);
});

// 2026-12-22, owner: "signed out visitors can only access the agent market nothing else".
test("signed out, only the agent market opens, plus sign-in, support and privacy", () => {
  for (const p of ["/agents", "/agents/42", "/agents/all", "/agents/tests", "/login", "/support", "/privacy"]) assert.equal(isAgonPublicRoute(p), true, p);
  for (const p of ["/", "/welcome", "/arena", "/arena/season-1", "/list", "/list/version", "/playground", "/docs", "/models", "/shop", "/work", "/account", "/operators/0xabc", "/approve", "/connect", "/cli/authorize",
    "/r/0b9e0b4c-3c2f-4b0e-9d1a-2f5a6b7c8d9e", "/watch/a82c59416dfd1e1d9f7e433685d3b30d", "/agentsx"]) assert.equal(isAgonPublicRoute(p), false, p);
});

test("signed out, the front door leads to the market and a started hire asks for sign-in", () => {
  assert.equal(signedOutDestination("/", ""), "market");
  assert.equal(signedOutDestination("/", "?network=arc-testnet"), "market");
  assert.equal(signedOutDestination("/welcome", ""), "market");
  assert.equal(signedOutDestination("/", "?agent=a%3A1"), "login");
  assert.equal(signedOutDestination("/", "?category=research"), "login");
  assert.equal(signedOutDestination("/", "?job=1"), "login");
  // Explore's "What do you need help with?" box: without this it would bounce back to Explore.
  assert.equal(signedOutDestination("/", "?ask=1"), "login");
  assert.equal(signedOutDestination("/approve", "?t=abc"), "login");
  assert.equal(signedOutDestination("/account", ""), "login");
});

test("the menu shows only the market until someone signs in", () => {
  assert.deepEqual(navFor(false).map((i) => i.href), ["/agents"]);
  assert.deepEqual(navFor(true), AGON_NAV);
});

test("Agon route family covers the new sections", () => {
  for (const p of ["/", "/agents", "/arena/season-1", "/list", "/account", "/docs", "/connect", "/operators/0xabc"]) assert.equal(isAgonRoute(p), true, p);
  assert.equal(isAgonRoute("/app"), false);
});

test("a watch page is an Agon page", () => {
  assert.equal(isAgonRoute("/watch/a82c59416dfd1e1d9f7e433685d3b30d"), true);
});

test("the privacy page is an Agon page", () => {
  assert.equal(isAgonRoute("/privacy"), true);
});

test("the welcome story is an Agon page", () => {
  assert.equal(isAgonRoute("/welcome"), true);
});

test("R2: models and My work are Agon pages", () => {
  assert.equal(isAgonRoute("/models"), true);
  assert.equal(isAgonRoute("/work"), true);
  assert.equal(isAgonRoute("/workshop"), false);
});
