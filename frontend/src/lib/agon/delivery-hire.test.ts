import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { DELIVERY_FEE_BPS, DELIVERY_TIMES, deliveryGate, deliveryTime, feeLabel, jobTotals, neverSent } from "./delivery-hire.ts";
import type { AgonHealth, AgonListing } from "./types.ts";

const listing = (over: Partial<AgonListing> = {}) => ({ status: "Listed", verification: { status: "Verified" }, risk: { quarantineReason: null }, endpointQa: { status: "passed" }, payment: { rail: "Escrow" }, ...over }) as unknown as AgonListing;
const health = (open?: boolean) => ({ ok: true, service: "agon", capabilities: { jobEscrowCalldataSupported: open } }) as unknown as AgonHealth;

test("the fee is added to the price, rounded down as the contract does", () => {
  const t = jobTotals("2", DELIVERY_FEE_BPS)!;
  assert.deepEqual([t.price, t.fee, t.total], [2_000_000n, 100_000n, 2_100_000n]);
  assert.equal(jobTotals("0.000019", 500)!.fee, 0n);
  assert.equal(jobTotals("0.000021", 500)!.fee, 1n);
  assert.equal(jobTotals("1", 250)!.total, 1_025_000n, "the server can name another fee");
  assert.equal(feeLabel(500), "Agon fee (5%)");
});

test("a price that cannot be paid exactly gives no total", () => {
  for (const bad of ["", "0", "0.00", "-1", "1.0000001", "1,5", "abc", ".5", "01"]) assert.equal(jobTotals(bad, 500), null, bad);
});

test("every delivery time is one the contract takes", () => {
  for (const t of DELIVERY_TIMES) assert.ok(t.hours >= 1 && t.hours <= 720);
  assert.equal(deliveryTime(72), "3 days");
});

test("the form opens only when the server takes these jobs", () => {
  assert.equal(deliveryGate(listing(), true, health(true)).kind, "open");
  assert.equal(deliveryGate(listing(), true, undefined).kind, "loading");
  assert.equal(deliveryGate(listing(), true, null).kind, "failed");
  for (const h of [health(false), health()]) assert.equal(deliveryGate(listing(), true, h).kind, "closed");
  assert.equal(deliveryGate(listing(), false, health(true)).kind, "closed");
  assert.equal(deliveryGate(listing({ risk: { quarantineReason: "held" } } as never), true, health(true)).kind, "closed");
});

test("only a payment that was surely never sent can be tried again", () => {
  for (const m of ["User rejected the request.", "transaction cancelled", "contract address is not part of ArcRun"]) assert.equal(neverSent(m), true, m);
  for (const m of ["transaction is still pending after 2 minutes; check the Arc explorer or try again", "Failed to fetch", "could not check tx state", ""]) assert.equal(neverSent(m), false, m);
});

test("the panel approves the full total and never pays twice", () => {
  const panel = readFileSync(new URL("../../components/agon/AgonJobEscrowPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /args: \[transaction\.to, totals\.total\]/, "the fee is held too, so approving the price alone fails");
  assert.doesNotMatch(panel, /FUND_ARC_TESTNET_JOB|font-mono|TagButton/);
  assert.match(panel, /attempt\.current \?\?=/, "trying again reuses the same job reference");
});
