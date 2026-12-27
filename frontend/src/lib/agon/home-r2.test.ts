import assert from "node:assert/strict";
import test from "node:test";

import { briefFor, dayOf, homeShortcuts, homeTasks } from "./home-r2.ts";
import { taskProblem } from "./hire-start.ts";
import type { ShopShelfService } from "./shop-shelf.ts";
import type { HireCategory } from "./stage-types.ts";

const service = (key: string, orderable = true): ShopShelfService => ({ key, title: key, youGet: "", pay: "per-call", deliveryTime: "", orderable, price: { amount: 1, currency: "USD" }, samplePrice: null });
const cats = (...ids: string[]) => ids.map((id) => ({ id, label: id, agon: 1, outside: 0 })) as unknown as HireCategory[];

const QUOTES = { id: "quotes", request: "Which of these two offers costs less?" };
const BLOCK = { id: "arc-block", request: "How many transactions are in block 76102336?" };
const titles = (...a: Parameters<typeof homeTasks>) => homeTasks(...a).map((t) => t.title);

test("the task list follows the Home frame when both of its tasks can be taken", () => {
  assert.deepEqual(titles([service("product-photos")], [QUOTES, BLOCK]), ["Compare two quotes", "Make product photos"]);
});

test("Home offers only tasks that something can take now", () => {
  for (const s of [[], [service("product-photos", false)]]) {
    assert.deepEqual(titles(s, [QUOTES, BLOCK]), ["Compare two quotes", "Look up a public record"]);
    assert.deepEqual(titles(s, [BLOCK]), ["Look up a public record"]);
    assert.deepEqual(titles(s, []), []);
    assert.deepEqual(titles(s, [{ id: "new-one", request: "Something this page has no title for" }]), []);
  }
  assert.equal(homeTasks([], [BLOCK])[0]!.fill, BLOCK.request, "the server's own words go into the box");
});

test("every task does one thing, and an example fits the request box and names no market site", () => {
  for (const t of [...homeTasks([], [QUOTES, BLOCK]), ...homeTasks([service("product-photos")], [QUOTES])]) {
    assert.equal(Boolean(t.fill) !== Boolean(t.href), true, t.title);
    if (t.fill) { assert.ok(t.fill.length >= 8 && t.fill.length <= 300); assert.doesNotMatch(t.fill, /polymarket/i); }
  }
});

test("Compare two quotes opens its own screen with an example that can be sent as it is", () => {
  const task = homeTasks([], [QUOTES])[0]!;
  const brief = briefFor(new URL(task.href!, "http://x").searchParams.get("task"))!;
  assert.equal(brief.title, task.title);
  assert.equal(taskProblem(brief.example), null);
  for (const other of [null, "", "nope", "constructor"]) assert.equal(briefFor(other), null);
});

test("shortcuts match the wide frames when all are open, and only offer what works otherwise", () => {
  assert.deepEqual(homeShortcuts(cats("research", "market_data"), [service("product-photos"), service("books")], true).map((s) => s.title), ["Research", "Product photos", "Use a model", "Bookkeeping"]);
  assert.deepEqual(homeShortcuts(cats("prediction", "research", "market_data", "social", "creative"), [], true).map((s) => s.title), ["Research", "Use a model", "Market data", "News"]);
  assert.deepEqual(homeShortcuts([], [], true).map((s) => s.title), ["Use a model"]);
  // 2026-12-27, owner: model replies stay off for now, so nothing points at them.
  assert.deepEqual(homeShortcuts(cats("research", "market_data"), [], false).map((s) => s.title), ["Research", "Market data"]);
  assert.deepEqual(homeShortcuts([], [], false), []);
});

test("a day reads as Today, Yesterday or a date", () => {
  const now = new Date(2026, 11, 23, 9);
  assert.equal(dayOf(new Date(2026, 11, 23, 1).toISOString(), now), "Today");
  assert.equal(dayOf(new Date(2026, 11, 22, 23).toISOString(), now), "Yesterday");
  assert.equal(dayOf(new Date(2026, 11, 20).toISOString(), now), "20 Dec");
  assert.equal(dayOf(new Date(2025, 11, 20).toISOString(), now), "20 Dec 2025");
  assert.equal(dayOf("", now), null);
});
