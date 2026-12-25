import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { checkedLine, fileBlock, fileHref, fileNotice, heldLine, recordLine } from "./proof-view.ts";
import type { AgonListing } from "./types.ts";

const listing = (status = "Verified", block = "78697698") => ({
  verification: { status, scope: { agentId: "1", listingId: "9", version: "2", category: "1" } },
  provenance: { sourceBlockNumber: block, sourceTxHash: "0x1", sourceLogIndex: 7 },
}) as unknown as AgonListing;

test("only a matching file is called unchanged, and a file that did not load is not called changed", () => {
  assert.equal(fileNotice("match").tone, "ok");
  for (const s of ["checking", "mismatch", "invalid", "unavailable"] as const) assert.notEqual(fileNotice(s).tone, "ok", s);
  assert.doesNotMatch(fileNotice("unavailable").title, /changed/);
  assert.equal(fileNotice("mismatch").tone, "error");
});

test("only a changed or broken file stops a hire", () => {
  for (const s of ["mismatch", "invalid"] as const) assert.ok(fileBlock(s), s);
  for (const s of ["checking", "match", "unavailable"] as const) assert.equal(fileBlock(s), null, s);
});

test("the check names its version and category only when Verified", () => {
  assert.match(checkedLine(listing()), /^Version 2, \w/);
  for (const s of ["Pending", "Unverified", "Expired", "Suspended", "Revoked"]) assert.doesNotMatch(checkedLine(listing(s)), /Version/, s);
});

test("the record line groups the block number", () => {
  assert.equal(recordLine(listing()), "Block 78,697,698, entry 7");
  assert.equal(recordLine(listing("Verified", "12")), "Block 12, entry 7");
});

test("only a plain https file address becomes a link", () => {
  assert.equal(fileHref("https://api.example.test/a.json"), "https://api.example.test/a.json");
  for (const bad of ["javascript:alert(1)", "http://a.test/x", "ipfs://abc", "https://u:p@a.test/", "data:text/html,x", ""]) assert.equal(fileHref(bad), null, bad);
});

test("every reason the server records has its own sentence", () => {
  const seen = ["missing_validated_version", "version_mismatch", "manifest_hash_mismatch", "provider_mismatch"].map(heldLine);
  assert.equal(new Set([...seen, heldLine("anything else")]).size, 5);
});

test("the page has no old styling and no chain names in this part", () => {
  const src = readFileSync(new URL("../../components/agon/ServiceProof.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /font-stencil|--hairline|uppercase|Arc |Testnet|USDC|ERC-/);
});
