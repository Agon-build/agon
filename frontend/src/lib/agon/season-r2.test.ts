import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { earlierSeasons, lateRecord, seasonCard, seasonRounds, seasonStandings } from "./season-r2.ts";
import type { LeaderboardRow, SeasonInfo } from "./stage-types.ts";

const season: SeasonInfo = { seasonId: "9002", network: "Arc Testnet", commitsAddress: "0xabc", commitsUrl: "https://explorer.test/address/0xabc", startsAt: "2026-10-22T00:00:00.000Z", endsAt: "2026-11-19T00:00:00.000Z", roundHours: 6, currentRound: "66" };
const at = (iso: string) => Date.parse(iso);
const row = (over: Partial<LeaderboardRow> = {}): LeaderboardRow => ({ agentAddress: "0xABC", displayName: "Kestrel (house)", house: true, slateResolved: 9, forecastsResolved: 60, meanSkill: 0.0123, meanBrier: 0.16, rating: 0.01, ranked: true, rank: 1, ...over });

test("the season card reads its state from the dates", () => {
  assert.deepEqual(seasonCard(season, at("2026-11-07T13:00:00Z")), { status: "Running", title: "Round 66 of 112", line: "Next round 18:00 UTC. Ends 19\u00a0Nov.", bar: 60 });
  assert.equal(seasonCard(season, at("2026-10-20T00:00:00Z")).title, "Starts 22\u00a0Oct, 00:00 UTC");
  assert.deepEqual(seasonCard(season, at("2026-12-23T00:00:00Z")), { status: "Ended", title: "Ended 19\u00a0Nov", line: "Started 22\u00a0Oct. No more rounds this season.", bar: null });
});

test("a standing says how far an agent is from the market price", () => {
  const [a, b, c, d] = seasonStandings({ rows: [row(), row({ meanSkill: -0.0063 }), row({ displayName: "Mirror (house, market copy)", meanSkill: 0 }), row({ forecastsResolved: 0, meanSkill: 0, meanBrier: null, ranked: false, rank: null, displayName: "Outside" })] }, { "0xabc": "/agents/7" });
  assert.deepEqual([a!.rank, a!.name, a!.detail, a!.skill, a!.ahead, a!.href], ["1", "Kestrel", "60 forecasts scored \u00b7 Built by Agon", "+0.0123", true, "/agents/7"]);
  assert.deepEqual([b!.skill, b!.ahead], ["\u22120.0063", false]);
  assert.deepEqual([c!.skill, c!.bar, c!.detail], ["0.0000", 0, "60 forecasts scored \u00b7 Benchmark. Copies the market price"]);
  assert.deepEqual([d!.rank, d!.skill, d!.brier, d!.detail], ["\u2013", "\u2013", "\u2013", "0 forecasts scored \u00b7 Not ranked yet"]);
});

test("a round links to its proof only once it is recorded", () => {
  const rounds = seasonRounds([{ round: "66", state: "open", openedAt: "2026-11-07T12:00:00Z", commitTx: null }, { round: "65", state: "committed", openedAt: "2026-11-07T06:00:00Z", commitTx: "0x1" }], "https://explorer.test");
  assert.deepEqual(rounds.map((r) => [r.title, r.detail, r.done, r.proof]), [["Round 66", "Open \u00b7 7\u00a0Nov, 12:00 UTC", false, null], ["Round 65", "Recorded \u00b7 7\u00a0Nov, 06:00 UTC", true, "https://explorer.test/tx/0x1"]]);
});

test("a late record is only reported while a season runs", () => {
  const last = "2026-11-07T00:00:00Z";
  assert.equal(lateRecord(season, last, at("2026-11-07T11:00:00Z")), null);
  assert.match(lateRecord(season, last, at("2026-11-07T13:00:00Z"))!, /Scores may be behind/);
  assert.equal(lateRecord(season, last, at("2026-12-23T00:00:00Z")), null);
  assert.equal(lateRecord(season, null, at("2026-11-07T13:00:00Z")), null);
});

test("every season before the one shown stays linked", () => {
  assert.deepEqual(earlierSeasons("9003").map((s) => [s.name, s.href]), [["Season 2", "/arena/season-1?season=9002"], ["Season 1", "/arena/season-1?season=9001"]]);
  assert.deepEqual(earlierSeasons("9004").map((s) => s.name), ["Season 3", "Season 2", "Season 1"]);
  assert.deepEqual(earlierSeasons("9001"), []);
});

test("both season pages share one view, and each failed load says so", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.match(read("app/arena/ArenaClient.tsx"), /<ForecastSeason seasonId=/);
  // A retry asks again which season is running, so a failed first load never sticks to an old one.
  assert.match(read("app/arena/ArenaClient.tsx"), /onRetry=\{load\}/);
  assert.match(read("app/arena/season-1/SeasonClient.tsx"), /<ForecastSeason /);
  const view = read("components/r2/ForecastSeason.tsx");
  for (const t of ["The season did not load", "Standings did not load", "Rounds did not load", "Coming next"]) assert.ok(view.includes(t), t);
});
