import assert from "node:assert/strict";
import test from "node:test";

import { hireItem, shopItem, workView } from "./my-work.ts";
import type { HistoryItem } from "./stage-types.ts";
import type { ShopOrderView } from "./shop-job.ts";

const hire = (over: Partial<HistoryItem> = {}): HistoryItem => ({ jobId: "0b9e0b4c-3c2f-4b0e-9d1a-2f5a6b7c8d9e", question: "Summarise this report", agent: "Ledger", state: "delivered", price: "0.05", createdAt: "2026-12-01T09:00:00.000Z", receiptUrl: "", ...over });
const order = (over: Partial<ShopOrderView> = {}): ShopOrderView => ({
  id: "ord_1", service: "brand-video", pay: "escrow", state: "delivered", brief: {}, price: { amount: 1, currency: "USD", usdCents: 100 },
  revisions: 0, changeNote: null, heldLine: null, acceptDeadline: null, reviewDeadline: null, refundDueAt: null, delivered: true,
  createdAt: "2026-12-02T09:00:00.000Z", updatedAt: "2026-12-02T10:00:00.000Z", ...over,
});

test("My work waits until both sources answer", () => {
  assert.equal(workView({ kind: "loading" }, { kind: "ready", items: [] }).state, "loading");
});

test("a source that failed is named and never reads as empty", () => {
  const v = workView({ kind: "error" }, { kind: "ready", items: [] });
  assert.deepEqual(v.failed, ["hires"]);
  assert.equal(v.empty, false);
  const both = workView({ kind: "error" }, { kind: "error" });
  assert.deepEqual(both.failed, ["hires", "shop"]);
  assert.equal(both.empty, false);
});

test("empty only when every source loaded with nothing in it", () => {
  assert.equal(workView({ kind: "ready", items: [] }, { kind: "ready", items: [] }).empty, true);
  assert.equal(workView({ kind: "ready", items: [] }, { kind: "off" }).empty, true);
});

test("delivered Shop work and samples go to Needs your review; the rest is Recent, newest first", () => {
  const v = workView({ kind: "ready", items: [hire()] }, { kind: "ready", items: [order(), order({ id: "ord_2", state: "accepted", updatedAt: "2026-12-03T09:00:00.000Z" }), order({ id: "ord_3", state: "sample_ready" })] });
  assert.deepEqual(v.review.map((i) => i.id), ["shop:ord_1", "shop:ord_3"]);
  assert.deepEqual(v.recent.map((i) => i.id), ["shop:ord_2", "hire:0b9e0b4c-3c2f-4b0e-9d1a-2f5a6b7c8d9e"]);
});

test("items link to their own receipt or order page", () => {
  assert.equal(hireItem(hire()).href, "/r/0b9e0b4c-3c2f-4b0e-9d1a-2f5a6b7c8d9e");
  assert.equal(shopItem(order()).href, "/shop/jobs/ord_1");
  assert.equal(shopItem(order()).title, "Brand video");
  assert.equal(hireItem(hire({ question: null })).title, "Hire of Ledger");
  assert.equal(hireItem(hire({ state: "mystery" })).status, "Mystery");
});
