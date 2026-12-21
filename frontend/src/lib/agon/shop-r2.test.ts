import assert from "node:assert/strict";
import test from "node:test";

import { bannedWordIn } from "./shop-copy.ts";
import type { ShopOrderState, ShopOrderView } from "./shop-job.ts";
import { cardText, jobScreen, money, orderTotals, previewOf, serviceRows, when } from "./shop-r2.ts";
import type { ShopShelfService } from "./shop-shelf.ts";

const svc = (over: Partial<ShopShelfService> = {}): ShopShelfService => ({
  key: "brand-video", title: "Brand video", youGet: "A video.", pay: "escrow", deliveryTime: "Within 2 days", orderable: true,
  price: { amount: 8000, currency: "NGN" }, samplePrice: { amount: 500, currency: "NGN" }, ...over,
});
const order = (state: ShopOrderState, over: Partial<ShopOrderView> & { preview?: unknown } = {}): ShopOrderView => ({
  id: "ord_1", service: "brand-video", pay: "escrow", state, brief: {}, price: { amount: 8000, currency: "NGN", usdCents: 520 },
  revisions: 0, changeNote: null, heldLine: null, acceptDeadline: "2026-12-22T15:00:00.000Z", reviewDeadline: "2026-12-25T15:00:00.000Z",
  refundDueAt: "2026-12-29T09:00:00.000Z", delivered: false, createdAt: "2026-12-20T09:00:00.000Z", updatedAt: "2026-12-20T09:00:00.000Z", ...over,
} as ShopOrderView);
const VIDEO = { kind: "video", url: "https://files.example.test/v.mp4" };

test("money and dates read the way the frames write them", () => {
  assert.equal(money({ amount: 8000, currency: "NGN" }), "NGN 8,000");
  assert.equal(money({ amount: 49, currency: "USD" }), "USD 49.00");
  assert.equal(money(null), null);
  assert.equal(when("2026-12-25T15:00:00.000Z"), "25 Dec, 15:00 UTC");
  assert.equal(when(null), null);
  assert.equal(when("nonsense"), null);
});

test("services: open ones link with a price, closed ones say so and do not link", () => {
  const rows = serviceRows([svc(), svc({ key: "product-photos", title: "Product photos", pay: "per-call", deliveryTime: "Within minutes", price: { amount: 1500, currency: "NGN" }, samplePrice: null }), svc({ key: "logo-kit", title: "Logo and brand kit", orderable: false, price: null })]);
  assert.deepEqual(rows.map((r) => [r.detail, r.price, r.href, r.icon]), [
    ["Sample first · Within 2 days", "NGN 8,000", "/shop/order/brand-video", "video"],
    ["Within minutes", "NGN 1,500", "/shop/order/product-photos", "photo"],
    ["Orders closed", null, null, "pen"],
  ]);
});

test("order totals: a sample then the full job, or one payment", () => {
  assert.deepEqual(orderTotals(svc()), { lines: [["Sample now", "NGN 500"], ["Full job later", "NGN 8,000"]], total: ["Both together", "NGN 8,500"], pay: "NGN 500" });
  assert.deepEqual(orderTotals(svc({ pay: "per-call", samplePrice: null, price: { amount: 1500, currency: "NGN" } })), { lines: [], total: ["One payment", "NGN 1,500"], pay: "NGN 1,500" });
});

test("only an https preview of a known kind counts as something to look at", () => {
  assert.equal(previewOf(order("delivered")), null, "today's API sends none");
  assert.deepEqual(previewOf(order("delivered", { preview: VIDEO })), VIDEO);
  assert.equal(previewOf(order("delivered", { preview: { kind: "video", url: "http://x.test/v" } })), null);
  assert.equal(previewOf(order("delivered", { preview: { kind: "pdf", url: "https://x.test/v" } })), null);
});

test("unseen work is never offered for acceptance", () => {
  const missing = jobScreen(order("delivered"), "Brand video");
  assert.equal(missing.key, "missing");
  assert.equal(missing.canAccept, false);
  assert.match(missing.notice!.body, /25 Dec, 15:00 UTC/);
  const seen = jobScreen(order("delivered", { preview: VIDEO }), "Brand video");
  assert.deepEqual([seen.key, seen.canAccept, seen.canChange, seen.canReject], ["review", true, true, true]);
  assert.equal(seen.notice!.title, "Review by 25 Dec, 15:00 UTC");
  assert.equal(jobScreen(order("delivered", { preview: VIDEO, revisions: 1 }), "Brand video").canChange, false, "one change only");
  const perCall = jobScreen(order("delivered", { pay: "per-call", preview: VIDEO }), "Product photos");
  assert.deepEqual([perCall.canAccept, perCall.canChange, perCall.canReject, perCall.subtitle], [true, false, false, "Product photos  ·  NGN 8,000 paid"]);
});

test("each order state has its own screen", () => {
  const keys = (["sample_paying", "sample_ready", "holding", "held", "working", "checking", "change_asked", "accepted", "rejected", "disputed", "refunded", "failed", "not_paid"] as ShopOrderState[]).map((s) => jobScreen(order(s), "Brand video").key);
  assert.deepEqual(keys, ["making-sample", "sample", "holding", "working", "working", "working", "change-requested", "accepted", "refund-pending", "dispute", "refunded", "failed", "not-paid"]);
  assert.equal(jobScreen(order("sample_ready"), "Brand video").canHold, true);
  assert.equal(jobScreen(order("working"), "Brand video").notice!.title, "Due 22 Dec, 15:00 UTC");
  assert.match(jobScreen(order("rejected"), "Brand video").notice!.body, /29 Dec, 09:00 UTC/);
  assert.equal(jobScreen(order("refunded", { acceptDeadline: null }), "Brand video").notice!.title, "Payment returned", "a sample refund is not a held refund");
  assert.equal(jobScreen(order("refunded"), "Brand video").notice!.title, "NGN 8,000 returned");
  assert.equal(jobScreen(order("working"), "Brand video").title, "Making your video");
  assert.equal(jobScreen(order("accepted", { samplePrice: { amount: 500, currency: "NGN" } } as Partial<ShopOrderView>), "Brand video").notice!.body, "The seller has been paid. The NGN 500 sample was a separate charge.");
  assert.equal(jobScreen(order("accepted"), "Brand video").notice!.body, "The seller has been paid. The sample was a separate charge.");
});

test("no screen text uses a banned word, an em dash or a plus as a word", () => {
  const states: ShopOrderState[] = ["sample_paying", "sample_ready", "not_paid", "holding", "held", "working", "checking", "delivered", "change_asked", "accepted", "rejected", "refunded", "failed", "disputed"];
  for (const s of states) for (const pay of ["escrow", "per-call"] as const) for (const preview of [undefined, VIDEO]) {
    const v = jobScreen(order(s, { pay, preview }), "Brand video");
    for (const t of [v.title, v.subtitle, v.notice?.title ?? "", v.notice?.body ?? ""]) {
      assert.equal(bannedWordIn(t), null, t);
      assert.ok(!t.includes("—") && !t.includes(" + "), t);
    }
  }
});

test("the preview card shows the buyer's own line", () => {
  assert.deepEqual(cardText(order("sample_ready", { brief: { name: "Mama's Bakery", sells: "Bakery", line: "Fresh by 7 am" } })), { headline: "Fresh by 7 am", label: "Bakery   /   01" });
  assert.deepEqual(cardText(order("sample_ready", { brief: {} })), { headline: "Your order", label: "Order   /   01" });
});
