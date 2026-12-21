import assert from "node:assert/strict";
import test from "node:test";

import { balanceView } from "./shop-balance.ts";
import { bannedWordIn, SHOP_COPY, shopErrorText } from "./shop-copy.ts";
import { jobView, type ShopOrderState, type ShopOrderView } from "./shop-job.ts";
import { moneyText, shelfCards, type ShopShelfService } from "./shop-shelf.ts";

const svc = (over: Partial<ShopShelfService> = {}): ShopShelfService => ({
  key: "brand-video", title: "Brand video", youGet: "A video.", pay: "escrow", deliveryTime: "Within 2 days", orderable: true,
  price: { amount: 75460, currency: "NGN", rateLine: "1 USD = 1,540 NGN, rate of 26 Nov" }, samplePrice: { amount: 2310, currency: "NGN" }, ...over,
});
const order = (state: ShopOrderState, over: Partial<ShopOrderView> = {}): ShopOrderView => ({
  id: "ord_1", service: "brand-video", pay: "escrow", state, brief: {}, price: { amount: 75460, currency: "NGN", usdCents: 4900 },
  revisions: 0, changeNote: null, heldLine: null, acceptDeadline: "2026-11-29T09:00:00.000Z", reviewDeadline: "2026-11-30T09:00:00.000Z",
  refundDueAt: "2026-12-03T09:00:00.000Z", delivered: false, createdAt: "2026-11-26T09:00:00.000Z", updatedAt: "2026-11-26T09:00:00.000Z", ...over,
});

test("money reads as the buyer's currency", () => {
  assert.equal(moneyText({ amount: 75460, currency: "NGN" }), "75,460 NGN");
  assert.equal(moneyText({ amount: 49, currency: "USD" }), "49.00 USD");
  assert.equal(moneyText(null), null);
});

test("an open card has a price, a sample price and an order link", () => {
  const [c] = shelfCards({ services: [svc()] });
  assert.deepEqual([c!.priceText, c!.sampleText, c!.rateLine, c!.action], ["75,460 NGN", "Sample 2,310 NGN", "1 USD = 1,540 NGN, rate of 26 Nov", { label: "Order", href: "/shop/order/brand-video" }]);
});

test("a card that is not open says the price comes after testing and cannot be ordered", () => {
  const [c] = shelfCards({ services: [svc({ orderable: false, price: null, samplePrice: null })] });
  assert.equal(c!.priceText, "Price set after testing");
  assert.equal(c!.action, null);
  assert.equal(c!.sampleText, null);
});

test("dollars with a note when there is no fresh rate", () => {
  const [c] = shelfCards({ services: [svc({ price: { amount: 49, currency: "USD", note: "Prices in US dollars until today's rate is in." }, pay: "per-call" })] });
  assert.deepEqual([c!.priceText, c!.rateLine, c!.sampleText], ["49.00 USD", "Prices in US dollars until today's rate is in.", null]);
});

test("the actions on a job follow its state", () => {
  assert.deepEqual(jobView(order("sample_ready")).actions, ["pay"]);
  assert.deepEqual(jobView(order("not_paid")).actions, [], "a closed order is ordered again from the shop");
  assert.deepEqual(jobView(order("delivered")).actions, ["accept", "change", "reject"]);
  assert.deepEqual(jobView(order("delivered", { revisions: 1 })).actions, ["accept", "reject"], "change hidden after one revision");
  assert.deepEqual(jobView(order("delivered", { pay: "per-call" })).actions, ["accept"]);
  for (const s of ["held", "working", "accepted", "refunded", "rejected", "failed", "change_asked"] as ShopOrderState[]) assert.deepEqual(jobView(order(s)).actions, [], s);
});

test("money held, deadlines and refund dates read in plain words", () => {
  const held = jobView(order("working"));
  assert.equal(held.heldLine, "Held until you accept. Back to you if the work is not delivered or you reject it.");
  assert.equal(held.deadlineLine, "Due by Sun 29 Nov 09:00 UTC, or your money comes back.");
  assert.equal(jobView(order("delivered")).deadlineLine, "Accepted for you on Mon 30 Nov 09:00 UTC if you do nothing.");
  assert.equal(jobView(order("rejected")).refundLine, "Your money comes back on Thu 3 Dec 09:00 UTC.");
  assert.equal(jobView(order("accepted")).heldLine, null);
  assert.equal(jobView(order("accepted")).final, true);
  assert.equal(jobView(order("failed")).final, false);
});

test("steps mark where the order is", () => {
  const v = jobView(order("delivered"));
  assert.deepEqual(v.steps.map((s) => s.status), ["done", "done", "done", "current", "next"]);
  assert.deepEqual(jobView(order("delivered", { pay: "per-call" })).steps.map((s) => s.key), ["brief", "delivered", "done"]);
});

test("the balance asks for a country first", () => {
  assert.equal(balanceView({ account: false, country: null, balance: null, banner: "" }).needsCountry, true);
  const b = balanceView({ account: true, country: "NG", balance: { amount: 30800, currency: "NGN", rateLine: "1 USD = 1,540 NGN, rate of 26 Nov" }, banner: "" });
  assert.deepEqual([b.needsCountry, b.balanceText, b.detail, b.banner], [false, "30,800 NGN", "1 USD = 1,540 NGN, rate of 26 Nov", "Test money. Nothing here is real yet."]);
});

test("errors: the server's words, never a banned word", () => {
  assert.equal(shopErrorText("Your balance is too low for this. Add test money and try again.", "insufficient_funds"), "Your balance is too low for this. Add test money and try again.");
  assert.equal(shopErrorText("wallet frozen", "frozen"), SHOP_COPY.fallback);
  assert.equal(shopErrorText(null, "network_unavailable"), SHOP_COPY.offline);
});

test("no shop copy contains a banned word, an em dash or a plus used as a word", () => {
  const states: ShopOrderState[] = ["sample_paying", "sample_ready", "not_paid", "holding", "held", "working", "checking", "delivered", "change_asked", "accepted", "rejected", "refunded", "failed", "disputed"];
  const texts = [
    ...Object.values(SHOP_COPY),
    ...states.flatMap((s) => { const v = jobView(order(s)); return [v.status, v.heldLine ?? "", v.deadlineLine ?? "", v.refundLine ?? "", ...v.steps.map((x) => x.label)]; }),
    ...shelfCards({ services: [svc(), svc({ orderable: false, price: null })] }).flatMap((c) => [c.priceText, c.sampleText ?? "", c.action?.label ?? ""]),
  ];
  for (const t of texts) {
    assert.equal(bannedWordIn(t), null, t);
    assert.ok(!t.includes("—") && !t.includes(" + "), t);
  }
  assert.equal(bannedWordIn("Search the market"), null);
  assert.equal(bannedWordIn("Your Wallet"), "wallet");
});

test("the shop is the front door only when the setting is exactly on", async () => {
  const { shopIsFrontDoor } = await import("./shop-home.ts");
  assert.equal(shopIsFrontDoor(undefined), false);
  assert.equal(shopIsFrontDoor(""), false);
  assert.equal(shopIsFrontDoor("true"), false);
  assert.equal(shopIsFrontDoor(" on "), true);
});

test("R2: a per-call order never says money is held", () => {
  for (const s of ["working", "delivered", "held"] as const) assert.equal(jobView(order(s, { pay: "per-call" })).heldLine, null, s);
  assert.equal(jobView(order("working", { pay: "per-call", heldLine: "Held until you accept." })).heldLine, null);
});
