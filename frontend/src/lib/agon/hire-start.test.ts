import assert from "node:assert/strict";
import test from "node:test";

import { canonicalManifestHash } from "./canonical.ts";
import { exampleFor, hireStart, TASK_MAX, taskProblem } from "./hire-start.ts";
import { AGON_PREVIEW_LISTINGS } from "./preview.ts";
import type { AgonListing } from "./types.ts";

const base = AGON_PREVIEW_LISTINGS.find((l) => l.verification.status === "Verified" && l.payment.directX402)!;
const listing: AgonListing = { ...base, chainId: "5042002" as AgonListing["chainId"], status: "Listed", risk: { ...base.risk, quarantineReason: null }, endpointQa: { ...base.endpointQa, status: "passed", endpointUrl: "https://a.example/x" } } as AgonListing;
const body = { service: { name: "Ledger", description: "Compares quotes." }, pricing: { amountUSDC: "0.200000" }, invocation: { requestSchema: { properties: { question: { type: "string" } } } } };
const recorded = (l: AgonListing, b: unknown): AgonListing => (b === undefined ? l : { ...l, manifest: { ...l.manifest, hash: canonicalManifestHash(b) } });
const ready = (l: AgonListing, b: unknown) => { const v = hireStart(recorded(l, b), b); assert.equal(v.state, "ready"); return v as Extract<typeof v, { state: "ready" }>; };

test("the start screen shows the agent, its price and which money it takes", () => {
  assert.deepEqual(ready(listing, body), { state: "ready", name: "Ledger", description: "Compares quotes.", price: "0.20", testnet: true, blocked: null, example: null });
  assert.equal(ready({ ...listing, chainId: "5042" as AgonListing["chainId"] }, body).testnet, false);
});

test("an agent that cannot be hired says why before a task is written", () => {
  assert.equal(ready({ ...listing, status: "Suspended" } as AgonListing, body).blocked, "Hiring is paused for now.");
  assert.equal(ready({ ...listing, risk: { ...listing.risk, quarantineReason: "x" } }, body).blocked, "Hiring is paused for now.");
  assert.match(ready({ ...listing, endpointQa: { ...listing.endpointQa, status: "failed" } } as AgonListing, body).blocked!, /availability check/);
  assert.match(ready(listing, { ...body, invocation: {} }).blocked!, /needs an update/);
});

test("a service file that changed after it was recorded stops the hire", () => {
  const v = hireStart(recorded(listing, body), { ...body, pricing: { amountUSDC: "0.010000" } });
  assert.ok(v.state === "ready" && /changed after/.test(v.blocked!));
});

test("a service file that could not be read does not block the hire or invent a price", () => {
  const v = ready(listing, undefined);
  assert.equal(v.blocked, null);
  assert.equal(v.price, null);
  assert.equal(v.description, null);
});

test("a task is checked before it is sent", () => {
  assert.equal(taskProblem("   "), "Describe your task.");
  assert.equal(taskProblem("help"), "Add a little more detail.");
  assert.equal(taskProblem("Compare these two quotes"), null);
  assert.match(taskProblem("a".repeat(TASK_MAX + 1))!, /300/);
});

test("Agon's own research and quote agents come with a question to try, and nobody else's do", () => {
  const at = (endpointUrl: string | null, firstParty = true) => exampleFor({ ...listing, firstParty, endpointQa: { ...listing.endpointQa, endpointUrl } } as AgonListing);
  const ledger = at("https://api.agon.surf/agon/agents/research/ledger");
  assert.equal(ledger, "How many transactions are in block 76102336?");
  assert.equal(at("https://api.agon.surf/agon/agents/research/compass/"), ledger);
  assert.match(at("https://api.agon.surf/agon/agents/business/quotes")!, /Which costs less\?$/);
  for (const q of [ledger!, at("https://api.agon.surf/agon/agents/business/quotes")!]) assert.equal(taskProblem(q), null);
  assert.equal(at("https://copy.example/agon/agents/research/ledger", false), null);
  assert.equal(at("https://api.agon.surf/agon/agents/specialists/pitch"), null);
  assert.equal(at(null), null);
});
