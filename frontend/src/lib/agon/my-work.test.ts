import assert from "node:assert/strict";
import test from "node:test";

import { currentHires, failedTitle, hireItem, replyItem, shopItem, workView, type WorkSource } from "./my-work.ts";
import type { ModelRequestView } from "./model-api.ts";
import type { HistoryItem } from "./stage-types.ts";
import type { ShopOrderView } from "./shop-job.ts";

const hire = (over: Partial<HistoryItem> = {}): HistoryItem => ({ jobId: "0b9e0b4c-3c2f-4b0e-9d1a-2f5a6b7c8d9e", question: "Summarise this report", agent: "Ledger", state: "delivered", price: "0.05", createdAt: "2026-12-01T09:00:00.000Z", receiptUrl: "", ...over });
const order = (over: Partial<ShopOrderView> = {}): ShopOrderView => ({
  id: "ord_1", service: "brand-video", pay: "escrow", state: "delivered", brief: {}, price: { amount: 1, currency: "USD", usdCents: 100 },
  revisions: 0, changeNote: null, heldLine: null, acceptDeadline: null, reviewDeadline: null, refundDueAt: null, delivered: true,
  createdAt: "2026-12-02T09:00:00.000Z", updatedAt: "2026-12-02T10:00:00.000Z", ...over,
});

const reply = (over: Partial<ModelRequestView> = {}): ModelRequestView => ({
  id: "req_1", state: "charged", reason: null, model: "claude-haiku-5-5", name: "Claude Haiku 5.5", provider: "Anthropic", replyLimit: 300, maximum: "0.005175",
  expiresAt: "2026-12-04T09:05:00.000Z", lines: { input: "0.00", reply: "0.00", fee: "0.005" }, reply: "Hi", stoppedAtLimit: false, warning: null, receipt: null,
  createdAt: "2026-12-04T09:00:00.000Z", ...over,
});
const none: WorkSource<never> = { kind: "ready", items: [] };

test("My work waits until every source answers", () => {
  assert.equal(workView({ kind: "loading" }, none, none).state, "loading");
  assert.equal(workView(none, none, { kind: "loading" }).state, "loading");
});

test("a source that failed is named and never reads as empty", () => {
  const v = workView({ kind: "error" }, none, none);
  assert.deepEqual(v.failed, ["hires"]);
  assert.equal(v.empty, false);
  const both = workView({ kind: "error" }, { kind: "error" }, none);
  assert.deepEqual(both.failed, ["hires", "shop"]);
  assert.equal(both.empty, false);
});

test("empty only when every source loaded with nothing in it", () => {
  assert.equal(workView(none, none, none).empty, true);
  assert.equal(workView(none, { kind: "off" }, { kind: "off" }).empty, true);
});

test("delivered Shop work and samples go to Needs your review; the rest is Recent, newest first", () => {
  const v = workView({ kind: "ready", items: [hire()] }, { kind: "ready", items: [order(), order({ id: "ord_2", state: "accepted", updatedAt: "2026-12-03T09:00:00.000Z" }), order({ id: "ord_3", state: "sample_ready" })] }, none);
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

test("replies join the list in date order and open on the Models page", () => {
  const v = workView({ kind: "ready", items: [hire()] }, { kind: "ready", items: [order({ state: "accepted" })] }, { kind: "ready", items: [reply()] });
  assert.deepEqual(v.recent.map((i) => i.id), ["model:req_1", "shop:ord_1", "hire:0b9e0b4c-3c2f-4b0e-9d1a-2f5a6b7c8d9e"]);
  const item = replyItem(reply());
  assert.deepEqual([item.source, item.title, item.status, item.tone, item.href], ["model", "Reply from Claude Haiku 5.5", "Reply ready", "ok", "/models?request=req_1"]);
  assert.equal(replyItem(reply({ reply: null })).status, "Finished");
  assert.deepEqual([replyItem(reply({ state: "charging" })).status, replyItem(reply({ state: "charging" })).tone], ["Confirming payment", "waiting"]);
  assert.deepEqual([replyItem(reply({ state: "running", reply: null })).status, replyItem(reply({ state: "reserved", reply: null })).tone], ["Writing", "waiting"]);
  assert.deepEqual([replyItem(reply({ state: "not_charged", reason: "declined", reply: null })).status, replyItem(reply({ state: "not_charged", reply: null })).tone], ["Not charged", "attention"]);
});

test("replies that fail to load are named, and a server without them is not a failure", () => {
  const v = workView(none, none, { kind: "error" });
  assert.deepEqual([v.failed, v.empty], [["replies"], false]);
  assert.equal(workView(none, none, { kind: "off" }).failed.length, 0);
  assert.equal(failedTitle(["replies"]), "Your model replies could not be loaded");
  assert.equal(failedTitle(["hires"]), "Your hires could not be loaded");
  assert.equal(failedTitle(["shop"]), "Your Shop orders could not be loaded");
  assert.equal(failedTitle(["hires", "replies"]), "Your hires and model replies could not be loaded");
  assert.equal(failedTitle(["hires", "shop", "replies"]), "Your work could not be loaded");
});

test("a price nobody paid leaves My work once it runs out, and the page can say so", () => {
  const now = Date.parse("2026-12-01T10:00:00.000Z");
  const price = (jobId: string, createdAt: string) => hire({ jobId, state: "quoted", createdAt });
  const items = [price("new", "2026-12-01T09:50:00.000Z"), price("old", "2026-12-01T09:40:00.000Z"), price("odd", "nonsense"), hire({ jobId: "done" })];
  assert.deepEqual(currentHires(items, now).map((h) => h.jobId), ["new", "done"]);
  assert.equal(hireItem(items[0]!).status, "Not paid");
  const v = workView({ kind: "ready", items }, none, none, now);
  assert.deepEqual([v.recent.length, v.unpaid, v.empty], [2, true, false]);
  const only = workView({ kind: "ready", items: [items[1]!] }, none, none, now);
  assert.deepEqual([only.empty, only.unpaid], [true, true]);
  assert.equal(workView({ kind: "ready", items: [hire()] }, none, none, now).unpaid, false);
});
