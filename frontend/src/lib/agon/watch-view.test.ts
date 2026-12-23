import assert from "node:assert/strict";
import test from "node:test";

import { marketRow, watchPageView, whenText } from "./watch-view.ts";

const base = { question: "Q?", url: "https://polymarket.com/event/x/y", outcome: null, yesBps: 9820, updatedAt: "2026-10-23T00:00:00Z" };

test("each market's state reads in plain words", () => {
  assert.deepEqual([marketRow({ ...base, status: "open" }).state, marketRow({ ...base, status: "open" }).detail], ["Open", "98% chance of Yes"]);
  assert.equal(marketRow({ ...base, status: "open", yesBps: 5 }).detail, "Under 1% chance of Yes");
  assert.equal(marketRow({ ...base, status: "open", yesBps: 9950 }).detail, "Over 99% chance of Yes");
  assert.equal(marketRow({ ...base, status: "proposed" }).state, "Result proposed");
  assert.equal(marketRow({ ...base, status: "disputed" }).state, "Result challenged");
  assert.equal(marketRow({ ...base, status: "settled", outcome: "no" }).state, "Settled: No");
  assert.equal(marketRow({ ...base, status: "settled", outcome: "split" }).state, "Settled: 50-50");
});

test("alert times are relative, newest first, and the summary counts settled markets", () => {
  const now = new Date("2026-10-23T01:00:00Z");
  assert.equal(whenText("2026-10-23T00:59:40Z", now), "Just now");
  assert.equal(whenText("2026-10-23T00:28:00Z", now), "32 min ago");
  assert.equal(whenText("2026-10-22T20:00:00Z", now), "5 h ago");
  const view = watchPageView({
    watchId: "w", status: "active", endsAt: "2026-12-22T00:26:46Z",
    markets: [{ ...base, status: "settled", outcome: "yes" }, { ...base, status: "open" }],
    alerts: [{ kind: "challenged", title: "First", body: "b", at: "2026-10-23T00:10:00Z" }, { kind: "settled", title: "Second", body: "b", at: "2026-10-23T00:50:00Z" }],
  }, now);
  assert.equal(view.alerts[0]!.title, "Second");
  assert.deepEqual(view.alerts.map((a) => a.tone), ["ok", "error"]);
  assert.equal(view.notice.title, "Watching 2 markets");
  assert.match(view.notice.body, /^1 settled so far\. Ends when every market settles, or on 22 December\./);
  for (const s of [view.notice.body, ...view.markets.map((m) => m.detail)]) assert.ok(!s.includes("—") && !/ \+ /.test(s), s);
});

test("an ended watch says how many markets settled, and is green only when all did", () => {
  const at = new Date("2026-12-23T00:00:00Z");
  const done = { watchId: "w", status: "done", endsAt: "2026-12-22T00:26:46Z", alerts: [] };
  const all = watchPageView({ ...done, markets: [{ ...base, status: "settled", outcome: "yes" }] }, at);
  assert.deepEqual([all.ended, all.notice], [true, { tone: "ok", title: "This watch has ended", body: "1 of 1 market settled." }]);
  const some = watchPageView({ ...done, markets: [{ ...base, status: "settled", outcome: "yes" }, { ...base, status: "open" }] }, at);
  assert.deepEqual([some.notice.tone, some.notice.body], ["waiting", "1 of 2 markets settled."]);
});

test("an alert kind this page does not know still shows", () => {
  const view = watchPageView({ watchId: "w", status: "active", endsAt: "2026-12-22T00:26:46Z", markets: [], alerts: [{ kind: "new_kind", title: "T", body: "b", at: "2026-10-23T00:50:00Z" }] }, new Date("2026-10-23T01:00:00Z"));
  assert.deepEqual([view.alerts[0]!.title, view.alerts[0]!.tone], ["T", "waiting"]);
});

test("a watched market between two named sides reads by name", () => {
  const game = { question: "Heat vs. Jazz", url: "https://polymarket.com/event/x/y", updatedAt: "2026-11-11T00:00:00Z", labels: ["Heat", "Jazz"] as [string, string] };
  assert.equal(marketRow({ ...game, status: "open", outcome: null, yesBps: 7650 }).detail, "77% chance of Heat");
  assert.equal(marketRow({ ...game, status: "settled", outcome: "no", yesBps: 0 }).state, "Settled: Jazz");
  assert.equal(marketRow({ ...game, labels: null, status: "settled", outcome: "yes", yesBps: 10000 }).state, "Settled: Yes");
});
