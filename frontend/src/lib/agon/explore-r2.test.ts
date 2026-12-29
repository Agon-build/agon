import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { agentView, amount, categoryRows, choiceDetail, clarifyFor, compareView, evidenceRows, moneyLabel, moneyOfChoices, outOf100, testsByAgent, unitFor, categoriesDownText } from "./explore-r2.ts";
import type { HireCategory, RoutePick } from "./stage-types.ts";
import type { ScoreRow, TestRun } from "./scores-api.ts";

const cat = (id: string, label: string, agon: number | null, outside: number | null) => ({ id, label, agon, outside }) as HireCategory;

test("Explore shows only the categories the backend offers, prediction included only when sent", () => {
  const hidden = categoryRows([cat("research", "Research and web search", 3, 2), cat("creative", "Images and creative", 0, 0)]);
  assert.deepEqual(hidden.map((r) => r.id), ["research", "creative"]);
  assert.equal(hidden[0]!.detail, "3 on Agon  ·  2 outside");
  assert.equal(hidden[1]!.detail, "Nothing listed yet");
  assert.equal(hidden[0]!.href, "/?category=research");
  assert.equal(categoryRows([cat("social", "News and social", null, null)])[0]!.detail, "Browse agents");
  const page = readFileSync(new URL("../../app/agents/page.tsx", import.meta.url), "utf8");
  assert.match(page, /getCategories\(\)/, "Explore reads categories from the backend");
  assert.doesNotMatch(page, /AGON_CATEGORIES|Prediction markets/, "no fixed category list on Explore");
});

test("money reads as test or real and drops trailing zeros", () => {
  assert.equal(unitFor("arc-testnet"), "test money");
  assert.equal(unitFor("arc"), "real money");
  assert.equal(amount("0.1600"), "0.16");
  assert.equal(amount("2"), "2.00");
  assert.equal(amount("0.012500"), "0.0125");
  assert.equal(amount(""), null);
  assert.equal(outOf100(91.6), "92 / 100");
  assert.equal(outOf100(null), null);
});

const part = (value: number | null, count: number, status: "rated" | "not_enough" | "coming_next" | "no_test" = value === null ? "not_enough" : "rated") => ({ value, count, atMinimum: status === "rated", status });
const row = (score: number | null): ScoreRow => ({
  agentId: "41", listingReference: "r41", categoryId: "1", firstParty: true, rank: 1, score, previousScore: null, change: null,
  parts: { playground: part(91, 8), arena: part(90, 4), paid: part(null, 0, "coming_next") }, counts: { tests: 8, forecasts: 4, paid: 0 },
});

test("a scored agent shows its score and evidence; an unscored one shows no invented numbers", () => {
  const scored = agentView({ agentId: "41", category: "1", windows: { all: row(92.2), "30d": null, "7d": null, "24h": null }, history: [], remainingTests: null }, true, "41");
  assert.equal(scored.kind, "scored");
  if (scored.kind === "scored") {
    assert.equal(scored.score, 92);
    assert.deepEqual(scored.rows.map((r) => [r.title, r.detail, r.value]), [
      ["Customer ratings", "Not collected yet", null],
      ["Arena", "Research results", "90 / 100"],
      ["Public tests", "8 scored runs", "91 / 100"],
    ]);
    assert.equal(scored.rows[2]!.href, "/agents/tests?agent=41");
  }
  const fresh = agentView(null, true, "43");
  assert.equal(fresh.kind, "new");
  if (fresh.kind === "new") assert.match(fresh.notice.body, /^The listing is verified\./);
  const listed = agentView({ agentId: "43", category: "1", windows: { all: row(null), "30d": null, "7d": null, "24h": null }, history: [], remainingTests: null }, false, "43");
  assert.equal(listed.kind, "new");
});

test("the ratings row counts ratings, not paid jobs", () => {
  const detail = (paid: ReturnType<typeof part>) => evidenceRows({ ...row(92), parts: { ...row(92).parts, paid } }, "41")[0]!.detail;
  assert.equal(detail(part(null, 0)), "No ratings yet");
  assert.equal(detail(part(null, 1)), "1 rating");
  assert.equal(detail(part(88, 4)), "4 ratings");
});

const run = (agentId: string, id: string): TestRun => ({ id, agentId, listingReference: `r${agentId}`, categoryId: "1", taskId: "t", variant: 1, source: "public", runner: null, score: 80, passed: true, durationMs: 1, error: null, createdAt: "2026-12-01T00:00:00Z" });

test("public tests group runs by agent and lead with scored agents", () => {
  const rows = testsByAgent([run("43", "a"), run("41", "b"), run("41", "c")], [{ ...row(90), agentId: "41" }]);
  assert.deepEqual(rows.map((r) => [r.agentId, r.runs, r.scored]), [["41", 2, "91 / 100"], ["43", 1, null]]);
});

const pick = (reference: string, group: RoutePick["group"], score: number | null, source: RoutePick["source"] = "agon"): RoutePick => ({
  source, reference, name: reference, provider: "", category: "research", description: "", method: "POST", network: "arc-testnet",
  rating: { tier: score === null ? "verified" : "scored", score, proof: score === null ? null : { score, playground: part(score, 5), arena: part(null, 0), paid: part(null, 0) } },
  reason: "", price: "0.20", fee: "0.01", total: "0.21", group,
});

test("the choice screen leads with the best proven agent and keeps the rest grouped", () => {
  const groups = { ranked: [pick("Ledger", "ranked", 92), pick("Atlas", "ranked", 70)], fresh: [pick("Folio", "new", null)], outside: [pick("Index", "outside", null, "circle")] };
  const view = compareView(groups, { reference: "Ledger", why: "Highest Agon score among the agents that fit" });
  assert.equal(view.lead?.pick.reference, "Ledger");
  assert.equal(view.lead?.why, "Highest score for this task");
  assert.equal(view.lead?.scoreLine, "92 out of 100 on Agon");
  assert.deepEqual(view.ranked.map((p) => p.reference), ["Atlas"]);
  assert.equal(choiceDetail(groups.fresh[0]!), "No score yet");
  assert.equal(choiceDetail(groups.outside[0]!), "Outside Agon  ·  No score");
  const onlyOutside = compareView({ ranked: [], fresh: [], outside: groups.outside }, { reference: "Index", why: "x" });
  assert.equal(onlyOutside.lead?.why, "Lowest price. Agon hasn't tested it");
  assert.equal(compareView({ ranked: [], fresh: [], outside: [] }, null).empty, true);
});

test("real money is said on the choice screen before anyone chooses", () => {
  const test1 = pick("Ledger", "ranked", 92);
  const real = { ...pick("Token price lookup", "outside", null, "circle"), network: "arc" } as RoutePick;
  const none = { ranked: [], fresh: [], outside: [] };
  assert.equal(moneyLabel(real.network), "Real money");
  assert.equal(moneyLabel(test1.network), "Test money");
  assert.equal(moneyOfChoices({ ...none, ranked: [test1] }), "Test money");
  assert.equal(moneyOfChoices({ ...none, outside: [real] }), "Real money");
  assert.equal(moneyOfChoices({ ...none, ranked: [test1], outside: [real] }), "Test and real money");
  assert.equal(moneyOfChoices(none), "Test money");
  for (const f of ["ChoiceList", "RouteCard"]) assert.match(readFileSync(new URL(`../../components/stage/${f}.tsx`, import.meta.url), "utf8"), /\{moneyLabel\((p|a)\.network\)\}/, `${f} says which money each row is paid in`);
  assert.match(readFileSync(new URL("../../components/stage/HireClient.tsx", import.meta.url), "utf8"), /moneyOfChoices\(mode\.groups\)/, "the top of the page says it too");
});

test("Explore offers business services only while the shop answers", () => {
  const page = readFileSync(new URL("../../app/agents/page.tsx", import.meta.url), "utf8");
  assert.match(page, /\{shop \? <li><R2Row href="\/shop"/);
});

test("a missing currency or quantity becomes one more detail; other refusals do not", () => {
  assert.deepEqual(clarifyFor("needs_currency")?.field, "currency");
  assert.deepEqual(clarifyFor("needs_quantity")?.field, "quantity");
  assert.equal(clarifyFor("mixed_currencies"), null);
  const hire = readFileSync(new URL("../../components/stage/HireClient.tsx", import.meta.url), "utf8");
  assert.match(hire, /clarifyFor\(quote\.code\)/, "a quote refusal that needs a detail asks for it on the route card");
});

test("the failed categories message names only what is open", () => {
  const down = "Agent categories are unavailable right now.";
  assert.equal(categoriesDownText({ models: false, shop: false }), down);
  assert.equal(categoriesDownText({ models: true, shop: false }), `${down} Models still work.`);
  assert.equal(categoriesDownText({ models: false, shop: true }), `${down} Business services still work.`);
  assert.equal(categoriesDownText({ models: true, shop: true }), `${down} Models and business services still work.`);
});
