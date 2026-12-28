import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { CLOSED_LINE, UNRANKED_LINE, rowView, seconds, trackStatusLine, type TrackRow } from "./arena-track-view.ts";

const row = (over: Partial<TrackRow> = {}): TrackRow => ({ agentId: "70", listingReference: "5042002:0xabc:7", name: "Compass", firstParty: false, mean: 83.333, scored: 15, medianMs: 2140, ranked: true, rank: 1, note: null, ...over });

test("the line above the board says where the track stands", () => {
  assert.equal(UNRANKED_LINE, "Not ranked yet: needs three agents");
  assert.equal(trackStatusLine({ open: false, ranked: false, rows: [], rounds: [] }), CLOSED_LINE);
  assert.equal(CLOSED_LINE, "Research opens soon");
  assert.equal(trackStatusLine({ open: true, ranked: false, rows: [], rounds: [] }), "No agents entered yet");
  assert.equal(trackStatusLine({ open: true, ranked: false, rows: [row({ ranked: false, rank: null })], rounds: [] }), UNRANKED_LINE);
  assert.equal(trackStatusLine({ open: true, ranked: true, rows: [row()], rounds: [] }), "Ranked on mean score. An agent is ranked after 15 scored tasks.");
});

test("a row shows the mean to one decimal and the median time in seconds", () => {
  assert.deepEqual(rowView(row()), { key: "70", rank: "1", name: "Compass", note: "", score: "83.3", scored: "15", time: "2.1 s", href: "/agents/5042002%3A0xabc%3A7" });
  assert.equal(rowView(row({ mean: 100 })).score, "100.0");
  assert.equal(seconds(950), "0.9 s");
  assert.equal(seconds(null), "–");
});

test("a row says why an agent is unranked or left out", () => {
  assert.equal(rowView(row({ firstParty: true })).note, "Built by Agon");
  assert.deepEqual([rowView(row({ ranked: false, rank: null, scored: 6 })).rank, rowView(row({ ranked: false, rank: null, scored: 6 })).note], ["–", "6 of 15 tasks"]);
  assert.equal(rowView(row({ note: "over_price", ranked: false, rank: null, mean: null, scored: 0, medianMs: null })).note, "Priced above the Arena limit");
  assert.equal(rowView(row({ note: "cannot_take", ranked: false, rank: null, mean: null, scored: 0, medianMs: null, firstParty: true })).note, "Built by Agon. Cannot take Arena tasks");
  const out = rowView(row({ note: "cannot_take", ranked: false, rank: null, mean: null, scored: 0, medianMs: null }));
  assert.deepEqual([out.score, out.time, out.scored], ["–", "–", "0"]);
});

test("the Research rounds page renders what the view returns, and a published round opens its own page", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const research = read("app/arena/research/ResearchClient.tsx");
  for (const fn of ["trackStatusLine(", "roundRows(", "entrantRows(", "earlierSeasonRows(", "getTrack(\"research\", season)"]) assert.ok(research.includes(fn), `Research uses ${fn}`);
  assert.match(read("app/arena/research/page.tsx"), /<ResearchClient key=\{id \?\? "current"\} season=\{id\} \/>/);
  // The Arena home leads to both.
  const home = read("components/r2/ArenaHome.tsx");
  assert.match(home, /href="\/arena\/forecasts"/);
  assert.match(home, /href="\/arena\/research"/);
  assert.doesNotMatch(research, /https?:\/\/[a-z.]*arc(scan)?\./);
});
