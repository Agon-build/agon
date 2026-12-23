import assert from "node:assert/strict";
import test from "node:test";

import type { AgonListing } from "./types.ts";
import { confirmFailure, fileLinkProblem, listingIdProblem, nextVersion, publishErrorText, railOf, readPending, versionProblem } from "./version-flow.ts";

const KEY = "0x" + "11".repeat(32), OWNER = "0xAa11111111111111111111111111111111111111";
const LISTING = { listingId: "12", agentId: "7", serviceKey: KEY, version: "3", providerSnapshot: OWNER } as AgonListing;
const FILE = { protocol: "agon-service/2", identity: { agentId: "7", serviceKey: KEY.toUpperCase().replace("0X", "0x") }, service: { name: "Ledger", version: "4" }, pricing: { rail: "x402", amountUSDC: "0.2" } };

test("the next version of the owner's own service passes", () => {
  assert.equal(nextVersion(LISTING), "4");
  assert.equal(versionProblem(LISTING, FILE, OWNER.toLowerCase()), null);
  assert.equal(versionProblem(LISTING, FILE, undefined), null, "the API decides when the wallet is not known here");
});

test("each reason a file cannot be published is named before anything is signed", () => {
  const title = (body: unknown, owner = OWNER) => versionProblem(LISTING, body, owner)?.title;
  assert.equal(title(FILE, "0x" + "22".repeat(20)), "This listing belongs to another wallet");
  assert.equal(title({ name: "Ledger", version: 1 }), "The file is in an older format");
  assert.equal(title(null), "The file is in an older format");
  assert.equal(title({ ...FILE, identity: { ...FILE.identity, agentId: "8" } }), "The file describes another service");
  assert.equal(title({ ...FILE, service: { version: "3" } }), "The file must say version 4");
});

test("the payment comes from the file", () => {
  assert.equal(railOf(FILE), "X402");
  assert.equal(railOf({ pricing: { rail: "escrow" } }), "Escrow");
  assert.equal(railOf({ pricing: {} }), null);
});

test("fields say what is wrong", () => {
  assert.equal(listingIdProblem(" 12 "), null);
  for (const bad of ["", "0", "-1", "abc", "1.5"]) assert.ok(listingIdProblem(bad));
  assert.equal(fileLinkProblem("https://a.example/service.json"), null);
  for (const bad of ["", "http://a.example/x", "a.example"]) assert.ok(fileLinkProblem(bad));
});

test("only a well-formed sent transaction is picked up again", () => {
  const ok = { operationId: "0b9e0b4c-3c2f-4b0e-9d1a-2f5a6b7c8d9e", txHash: "0x" + "ab".repeat(32) };
  assert.deepEqual(readPending({ ...ok, listingId: "12" }), { ...ok, listingId: "12" });
  assert.deepEqual(readPending(ok), { ...ok, listingId: null });
  for (const bad of [null, {}, { ...ok, txHash: "0x12" }, { ...ok, operationId: "1" }]) assert.equal(readPending(bad), null);
});

test("an unclear failure never claims that nothing was published", () => {
  assert.match(publishErrorText(new Error("User rejected the request.")), /Nothing was published/);
  assert.match(publishErrorText({ name: "AgonApiError", code: "not_owner", message: "x" }), /does not own/);
  assert.equal(publishErrorText({ code: "validation_failed", message: "The file changed." }), "The file changed.");
  assert.doesNotMatch(publishErrorText(new Error("transaction is still pending after 2 minutes")), /Nothing was published/);
  assert.equal(confirmFailure({ code: "receipt_unavailable" }).kind, "wait");
  assert.equal(confirmFailure({ code: "network_unavailable" }).kind, "wait");
  assert.equal(confirmFailure({ code: "receipt_invalid" }).kind, "failed");
  assert.equal(confirmFailure({ code: "not_found" }).kind, "mismatch");
});
