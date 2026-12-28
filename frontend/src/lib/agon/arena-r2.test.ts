import assert from "node:assert/strict";
import test from "node:test";

import { answerValue, arenaPhase, earlierSeasonRows, entrantHrefs, entrantRows, expectedLabel, familyTitle, latestPublished, researchSeasonName, roundFromPath, roundPageView, roundRows, seasonFromSearch, standingsView } from "./arena-r2.ts";
import type { TrackBoard, TrackRound, TrackRow } from "./arena-track-view.ts";

const season = { seasonId: "20001", network: "arc-testnet", explorer: "https://explorer.testnet.arc.io", commitsAddress: "0x1", startsAt: "2026-11-12T12:00:00.000Z", endsAt: "2026-12-10T12:00:00.000Z", roundHours: 24 };
const DURING = Date.parse("2026-12-01T00:00:00.000Z");
const AFTER = Date.parse("2026-12-21T00:00:00.000Z");
const row = (over: Partial<TrackRow>): TrackRow => ({ agentId: "1", listingReference: "5042002:0xabc:10", name: "Ledger", firstParty: true, mean: 90, scored: 30, medianMs: 3900, ranked: true, rank: 1, note: null, ...over });

test("the Arena is closed when the track is not open or its season has ended", () => {
  assert.equal(arenaPhase({ open: false, ranked: true, season }, DURING), "closed");
  assert.equal(arenaPhase({ open: true, ranked: true, season }, AFTER), "closed");
  assert.equal(arenaPhase({ open: true, ranked: false, season }, DURING), "unranked");
  assert.equal(arenaPhase({ open: true, ranked: true, season }, DURING), "ranked");
  assert.equal(arenaPhase({ open: true, ranked: true, season: null }, AFTER), "ranked");
});

test("only a published round leads the page", () => {
  const rounds: TrackBoard["rounds"] = [
    { round: 28, state: "open", openedAt: "2026-12-10T00:00:00.000Z" },
    { round: 27, state: "committed", openedAt: "2026-12-09T00:00:00.000Z" },
  ];
  assert.equal(latestPublished({ rounds }), 27);
  assert.equal(latestPublished({ rounds: rounds.slice(0, 1) }), null);
});

test("standings keep unranked agents unranked and show their progress", () => {
  const v = standingsView([
    row({ agentId: "3", name: "Scout", rank: null, ranked: false, scored: 8, mean: 70 }),
    row({ agentId: "2", name: "Folio Lab", rank: 2, mean: 82.5, scored: 20 }),
    row({ agentId: "1", name: "Ledger", rank: 1, mean: 90, scored: 30 }),
  ]);
  assert.deepEqual(v.map((r) => r.name), ["Ledger", "Folio Lab", "Scout"]);
  assert.deepEqual([v[0]!.rank, v[0]!.mean, v[0]!.tasks, v[0]!.bar], ["1", "90.0", "30 tasks", 90]);
  assert.deepEqual([v[2]!.rank, v[2]!.mean, v[2]!.tasks, v[2]!.bar, v[2]!.ranked], ["–", "–", "8 of 15 tasks", 0, false]);
  assert.equal(v[0]!.href, "/agents/5042002%3A0xabc%3A10");
  assert.match(v[2]!.label, /not ranked yet/);
});

test("question kinds get short titles and the expected value its own label", () => {
  assert.equal(familyTitle("market-end-date"), "When does the market close?");
  assert.equal(familyTitle("something-new"), "One factual question");
  assert.equal(expectedLabel("date"), "Expected date");
  assert.equal(expectedLabel("integer"), "Expected number");
  assert.equal(expectedLabel("name"), "Expected answer");
});

test("an answer shows the value the agent gave", () => {
  assert.equal(answerValue('{"agent":"Ledger","answer":"Block holds 2 transactions.","value":"2"}'), "2");
  assert.equal(answerValue("2026-12-30 or 2026-12-31"), "2026-12-30 or 2026-12-31");
  assert.equal(answerValue(null), "");
  assert.equal(answerValue("x".repeat(80)).length, 60);
});

const round = (over: Partial<TrackRound> = {}): TrackRound => ({
  round: 27, state: "committed", openedAt: "2026-12-09T14:26:33.258Z", tx: "0xb2",
  entrants: [
    { agentId: "1", listingReference: "5042002:0xabc:10", name: "Ledger", firstParty: true, status: "entered" },
    { agentId: "2", listingReference: "5042002:0xabc:11", name: "Folio Lab", firstParty: false, status: "entered" },
    { agentId: "3", name: "Scout", firstParty: false, status: "entered" },
  ],
  tasks: [{ taskId: "t1", family: "market-end-date", question: "Find the end date for spring-final.", valueType: "date", truth: "2026-12-30", void: false }],
  answers: [
    { taskId: "t1", agentId: "2", outcome: "delivered", score: 50, durationMs: 4200, excerpt: "2026-12-30 or 2026-12-31" },
    { taskId: "t1", agentId: "1", outcome: "delivered", score: 100, durationMs: 2100, excerpt: '{"value":"2026-12-30"}' },
    { taskId: "t1", agentId: "3", outcome: "timeout", score: 0, durationMs: null, excerpt: null },
  ],
  ...over,
});

test("a published round lists each answer, best first, with the expected value", () => {
  const v = roundPageView(round(), entrantHrefs(round()));
  assert.equal(v.published, true);
  assert.equal(v.status, "Published");
  const t = v.tasks[0]!;
  assert.deepEqual([t.title, t.expectedLabel, t.expected], ["When does the market close?", "Expected date", "2026-12-30"]);
  assert.deepEqual(t.answers.map((a) => [a.name, a.score, a.tone]), [["Ledger", "100", "ok"], ["Folio Lab", "50", "evidence"], ["Scout", "0", "attention"]]);
  assert.equal(t.answers[0]!.detail, "2026-12-30 · 2.1 s");
  assert.equal(t.answers[2]!.detail, "No answer in time");
  assert.equal(t.answers[2]!.href, null, "an entrant without a listing has no agent link");
  assert.deepEqual(v.best, { name: "Ledger", href: "/agents/5042002%3A0xabc%3A10" });
});

test("a declined question is not scored", () => {
  const v = roundPageView(round({ answers: [{ taskId: "t1", agentId: "1", outcome: "refused", score: 0, durationMs: 4, excerpt: null }] }));
  assert.deepEqual([v.tasks[0]!.answers[0]!.score, v.tasks[0]!.answers[0]!.detail], ["–", "Declined this question"]);
  assert.equal(v.best, null);
});

test("an unpublished or skipped round never shows questions or answers", () => {
  const open = roundPageView(round({ state: "open", tasks: undefined, answers: undefined }));
  assert.deepEqual([open.published, open.tasks.length, open.status], [false, 0, "In progress"]);
  const leaked = roundPageView(round({ state: "committing" }));
  assert.equal(leaked.tasks.length, 0, "answers sent early are still held back");
  assert.match(roundPageView(round({ state: "skipped" })).line, /skipped/);
});

test("the rounds list opens published rounds only", () => {
  const rows = roundRows([{ round: 28, state: "open", openedAt: "2026-12-20T14:00:00.000Z" }, { round: 27, state: "committed", openedAt: "2026-12-19T14:26:33.258Z", count: 9 }]);
  assert.deepEqual(rows.map((r) => [r.title, r.detail, r.href]), [["Round 28", "In progress \u00b7 20 Dec 2026", null], ["Round 27", "Published \u00b7 19 Dec 2026 \u00b7 9 answers", "/arena/rounds/27"]]);
});

test("the agents list gives the usual time and why one is left out", () => {
  const rows = entrantRows([row({}), row({ ranked: false, rank: null, scored: 6 }), row({ note: "over_price", ranked: false, rank: null, mean: null, scored: 0, medianMs: null })]);
  assert.deepEqual(rows.map((r) => [r.score, r.detail]), [["90.0", "Built by Agon \u00b7 30 tasks \u00b7 Usually 3.9 s"], ["90.0", "Built by Agon. 6 of 15 tasks \u00b7 Usually 3.9 s"], ["\u2013", "Built by Agon. Priced above the Arena limit"]]);
});

test("an earlier season's rounds open that season, not the one running", () => {
  const rounds = [{ round: 0, state: "committed" as const, openedAt: "2026-11-12T14:00:00.000Z", count: 9 }];
  assert.equal(roundRows(rounds, "20001")[0]!.href, "/arena/rounds/0?season=20001");
  assert.equal(roundRows(rounds)[0]!.href, "/arena/rounds/0");
});

test("earlier seasons are named in order with their dates", () => {
  assert.deepEqual([researchSeasonName("20001"), researchSeasonName("20002"), researchSeasonName("7")], ["Season 1", "Season 2", "Season 7"]);
  assert.deepEqual(earlierSeasonRows([{ seasonId: "20001", startsAt: season.startsAt, endsAt: season.endsAt }]), [
    { key: "20001", title: "Season 1", detail: "12 Nov 2026 to 10 Dec 2026", href: "/arena/research?season=20001" },
  ]);
  assert.deepEqual(earlierSeasonRows(undefined), [], "a server without the list shows none");
});

test("only a plain season number is read from the address", () => {
  assert.equal(seasonFromSearch("20001"), "20001");
  for (const bad of [null, undefined, "", "abc", "0", "-1", "1e4", "9".repeat(12)]) assert.equal(seasonFromSearch(bad), null, String(bad));
});

test("the first round of a season is round 0 and has a page", () => {
  assert.equal(roundFromPath("0"), 0);
  assert.equal(roundFromPath("27"), 27);
  for (const bad of ["", "00", "07", "-1", "1.5", "abc", "12345678"]) assert.equal(roundFromPath(bad), null, bad);
});
