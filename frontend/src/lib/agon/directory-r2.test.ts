import assert from "node:assert/strict";
import test from "node:test";

import { directoryCounts, directoryGroups, type ServiceFile } from "./directory-r2.ts";
import type { AgonListing } from "./types.ts";

type Over = { category?: string; price?: string | null; status?: string; verified?: boolean; firstParty?: boolean; body?: null };
const listing = (id: string, name: string, o: Over = {}) => ({
  id, agentId: id, listingId: id, category: o.category ?? "1", status: o.status ?? "Listed", firstParty: o.firstParty ?? true,
  manifest: { hash: "0x1", uri: "https://a.test/m.json", ...(o.body === null ? {} : { body: { name, description: `${name} does one job.`, pricing: o.price === null ? {} : { amountUSDC: o.price ?? "0.20" } } }) },
  verification: { status: o.verified === false ? "Unverified" : "Verified" }, risk: { unverified: false, warning: null, quarantineReason: null },
}) as unknown as AgonListing;
const all = { category: "", query: "", sort: "score" as const };
const names = (g: ReturnType<typeof directoryGroups>) => g.map((x) => [x.key, x.rows.map((r) => r.name)]);

test("scored agents lead by score, then unscored, then paused", () => {
  const groups = directoryGroups([listing("1", "Low"), listing("2", "New"), listing("3", "High"), listing("4", "Held up", { status: "Suspended" })], { ...all, scores: new Map([["1", 60], ["3", 91.6], ["4", 99]]) });
  assert.deepEqual(names(groups), [["scored", ["High", "Low"]], ["fresh", ["New"]], ["paused", ["Held up"]]]);
  assert.equal(groups[0]!.rows[0]!.note, "Research  ·  92 out of 100");
  assert.equal(groups[2]!.rows[0]!.note, "Research", "a paused agent shows no score to choose it by");
});

test("scores that could not be read never call an agent unscored", () => {
  const groups = directoryGroups([listing("1", "Ledger")], { ...all, scores: null });
  assert.deepEqual(names(groups), [["all", ["Ledger"]]]);
  assert.doesNotMatch(groups[0]!.rows[0]!.note, /score|out of/);
});

test("price order puts the cheapest first and agents with no price last", () => {
  const groups = directoryGroups([listing("1", "None", { price: null }), listing("2", "Dear", { price: "2" }), listing("3", "Also none", { price: null }), listing("4", "Cheap", { price: "0.05" })], { ...all, sort: "price", scores: new Map() });
  assert.deepEqual(groups[0]!.rows.map((r) => [r.name, r.price]), [["Cheap", "0.05"], ["Dear", "2.00"], ["None", null], ["Also none", null]]);
});

test("category and search narrow the list together", () => {
  const list = [listing("1", "Ledger"), listing("2", "Tide", { category: "2" }), listing("3", "Folio")];
  assert.deepEqual(names(directoryGroups(list, { ...all, category: "2", scores: new Map() })), [["fresh", ["Tide"]]]);
  assert.deepEqual(names(directoryGroups(list, { ...all, query: "folio", scores: new Map() })), [["fresh", ["Folio"]]]);
  assert.deepEqual(directoryGroups(list, { ...all, category: "2", query: "folio", scores: new Map() }), []);
});

test("a service file read later gives the name, and a changed or unread one says so", () => {
  const files = new Map<string, ServiceFile>([["2", { state: "changed", body: { name: "Moved", description: "x" } }], ["3", { state: "unread" }]]);
  const rows = directoryGroups([listing("1", "", { body: null }), listing("2", "", { body: null }), listing("3", "", { body: null, verified: false })], { ...all, scores: new Map(), files })[0]!.rows;
  assert.deepEqual(rows.map((r) => r.name), ["Agent 1", "Moved", "Agent 3"]);
  assert.equal(rows[0]!.line, null);
  assert.match(rows[1]!.note, /Service file changed, can't be hired/);
  assert.equal(rows[2]!.note, "Research  ·  Not verified  ·  Details unavailable");
});

test("job totals attach only to Agon's own agents", () => {
  const activity = { "1": { jobsCompleted: 1, earnedUSDC: "0.2" }, "2": { jobsCompleted: 9, earnedUSDC: "2" } };
  const rows = directoryGroups([listing("1", "Ledger"), listing("2", "Other", { firstParty: false })], { ...all, scores: new Map(), activity })[0]!.rows;
  assert.match(rows[0]!.note, /1 job done/);
  assert.doesNotMatch(rows[1]!.note, /done/);
});

test("the count line leaves out zeros and unread scores", () => {
  assert.equal(directoryCounts({ listed: 12, verified: 9, scored: 5 }, true), "12 agents  ·  9 verified  ·  5 scored");
  assert.equal(directoryCounts({ listed: 1, verified: 0, scored: 0 }, false), "1 agent");
});
