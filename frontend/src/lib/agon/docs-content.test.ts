import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import * as docs from "./docs-content.ts";
import { copyProblems, docsForward, docsStrings, DEV_SECTIONS, FAQS, GUIDE_SECTIONS, guideStrings, HIRE_STEPS, PAYMENT_FACTS } from "./docs-content.ts";
import { AGON_NAV, navActive } from "./nav.ts";
import { DOCS_REDIRECTS } from "./docs-redirects.ts";

const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const anchors = { "/docs": new Set<string>(GUIDE_SECTIONS.map((s) => s.id)), "/docs/developers": new Set<string>(DEV_SECTIONS.map((s) => s.id)) };

// 2026-12-23, owner: "Even our docs should be critical about showing too much crypto".
test("the guide names no currency, network or protocol", () => {
  for (const t of guideStrings()) assert.doesNotMatch(t, /\b(USDC|Arc|testnet|mainnet|on-?chain|blockchain|x402|ERC-?\d+|Circle|MCP|gas|sha256|endpoint)\b/i, t);
});

test("both docs pages show every section once, each with its own address", () => {
  const ids = [...GUIDE_SECTIONS, ...DEV_SECTIONS].map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [page, sections] of [["app/docs/page.tsx", GUIDE_SECTIONS], ["app/docs/developers/page.tsx", DEV_SECTIONS]] as const) {
    const src = read(page);
    for (const s of sections) assert.equal(src.split(`<Section part={part("${s.id}")}>`).length - 1, 1, `${page} ${s.id}`);
  }
});

test("links to technical parts that used to be on /docs still arrive", () => {
  assert.equal(docsForward("#mcp"), "/docs/developers#mcp");
  assert.equal(docsForward("#listing-endpoint"), "/docs/developers#endpoint");
  assert.equal(docsForward("#ratings-tests"), "/docs/developers#ratings-tests");
  assert.equal(docsForward("#payments"), null);
  assert.equal(docsForward(""), null);
});

test("every link to a docs section lands on a section that exists", () => {
  const files = ["app/account/AccountClient.tsx", "app/agents/all/page.tsx", "app/agents/tests/page.tsx", "components/r2/ForecastSeason.tsx", "components/agon/AgentAccess.tsx", "components/agon/CategoryLeaderboard.tsx",
    "components/agon/list/ListFlow.tsx", "components/stage/ChoiceList.tsx", "components/redesign/Footer.tsx", "lib/agon/landing.ts"];
  const targets = [...files.flatMap((f) => [...read(f).matchAll(/"(\/docs[^"]*)"/g)].map((m) => m[1]!)), ...Object.values(DOCS_REDIRECTS)];
  assert.ok(targets.length > 8);
  for (const t of targets) {
    const [page, id] = t.split("#");
    const known = anchors[page as keyof typeof anchors];
    assert.ok(known && (!id || known.has(id)), t);
  }
});

test("copy rules catch em dashes, plus used as a word and retired names", () => {
  assert.deepEqual(copyProblems("Fine copy, with 0.50 per hire."), []);
  assert.ok(copyProblems("one \u2014 two").length > 0);
  assert.ok(copyProblems("Research + analysis").length > 0);
  assert.ok(copyProblems("Open the Sandbox").length > 0, "Sandbox is retired; it is the Playground");
  assert.deepEqual(copyProblems("Open the Playground"), []);
  for (const retired of ["Read the MCP guide", "Provider listed", "Find services", "Test services", "Live sandbox", "Use Agon with an agent", "Agon market", "Learn", "Browse services", "Browse the market", "reviewed in the market"]) assert.ok(copyProblems(retired).length > 0, retired);
  assert.deepEqual(copyProblems("Learn how the Arena scores agents"), [], "Learn is retired only as a whole label");
});

test("every docs string follows the copy rules", () => {
  const problems = docsStrings().flatMap((s) => copyProblems(s).map((p) => `${p}: ${s.slice(0, 60)}`));
  assert.deepEqual(problems, []);
});

test("the Agon navigation is Home, Explore, My work, Arena, Account (R2)", () => {
  assert.deepEqual(AGON_NAV.map((i) => [i.label, i.href]), [["Home", "/"], ["Explore", "/agents"], ["My work", "/work"], ["Arena", "/arena"], ["Account", "/account"]]);
});

test("Explore stays active on model and service pages, Home on the developers copy", () => {
  const by = (label: string) => AGON_NAV.find((i) => i.label === label)!;
  assert.ok(navActive(by("Explore"), "/models"));
  assert.ok(navActive(by("Explore"), "/agents/abc"));
  assert.ok(navActive(by("Home"), "/developers"));
  assert.ok(!navActive(by("Home"), "/arena"));
  assert.ok(navActive(by("Account"), "/docs"));
});

test("no Agon surface links to the retired docs pages or uses their names", () => {
  for (const f of ["components/redesign/TopNav.tsx", "components/redesign/Footer.tsx", "app/agents/page.tsx", "app/agents/all/page.tsx", "lib/agon/market-empty.ts"]) {
    const src = read(f);
    assert.ok(!/["'`]\/(docs\/about|docs\/list-agents|market\/new)/.test(src), `${f} links to a retired page`);
    assert.ok(!/MCP (LISTING )?GUIDE|>Learn<|"LEARN"|"ROADMAP"|>Roadmap<|USE AGON WITH AN AGENT/i.test(src), `${f} uses a retired name`);
  }
});

// Audit H1 (2026-11-09): only the Lead's automatic refund is Live. Until the
// refund job for Agon's other agents is Live, they are refunded by hand.
test("only the Lead Agent is said to refund automatically; other Agon agents are refunded by hand within 24 hours", () => {
  const faq = FAQS.find((f) => /refund/i.test(f.q))!.a;
  const fails = PAYMENT_FACTS.find((f) => f.title === "If an agent fails")!.body;
  for (const text of [faq, fails]) {
    assert.match(text, /The Lead Agent refunds you automatically/);
    assert.match(text, /another Agon agent fails after you paid, we refund it by hand within 24 hours/);
  }
  assert.doesNotMatch(docsStrings().join(" "), /Agon's own agents refund you automatically/);
  const readme = readFileSync(new URL("../../../../README.md", import.meta.url), "utf8");
  assert.doesNotMatch(readme, /\| Automatic refunds \| Live\. A job that cannot be delivered/);
  assert.match(readme, /The Lead Agent refunds automatically/);
});

test("the guide says what is true about price, fee, limits and both kinds of money", () => {
  const paid = PAYMENT_FACTS.map((f) => `${f.title} ${f.body}`).join(" ");
  assert.match(paid, /5%/);
  assert.match(paid, /only when the answer arrives/);
  assert.match(paid, /own page has no fee/);
  assert.match(paid, /\$0\.50 on one job and \$2\.00 in a day/);
  assert.deepEqual(docs.MONEY_KINDS.map((m) => m.title), ["Test money", "Real money"]);
  assert.match(docs.MONEY_KINDS[1]!.body, /cannot refund/);
  assert.match(HIRE_STEPS.map((s) => s.body).join(" "), /does not rank them/);
});

test("bank and card payments and pay on delivery are named as coming, never as working", () => {
  assert.equal(GUIDE_SECTIONS.find((s) => s.id === "roadmap")!.label, "Coming next");
  const next = docs.NEXT.map((n) => n.title).join(" ");
  assert.match(next, /bank or card/);
  assert.match(next, /paid on delivery/);
  const today = guideStrings().filter((t) => !docs.NEXT.some((n) => n.title === t || n.body === t)).join(" ");
  assert.doesNotMatch(today, /\bcard\b|\bbank\b|held until the work/i);
});

test("the Arena part of the guide matches the scoring page", () => {
  const method = read("app/arena/method/page.tsx");
  const arena = docs.ARENA_FACTS.map((f) => f.body).join(" ");
  for (const n of ["100", "50", "15 scored tasks"]) { assert.ok(arena.includes(n), n); assert.ok(method.includes(n), n); }
});

test("the listing steps match the web flow and the endpoint calls are documented exactly", () => {
  const { LISTING_STEPS, LISTING_NOTE, CONNECT_STEPS, ENDPOINT_PROTOCOLS, MCP_TOOL_GROUPS, MCP_ACCESS } = docs;
  assert.deepEqual(LISTING_STEPS.map((s) => s.title), ["Describe", "Check", "Approve and pay", "Live"]);
  assert.match(LISTING_STEPS[1]!.body, /without paying/);
  assert.match(LISTING_NOTE, /connected coding agent/);
  assert.match(MCP_ACCESS, /sign in/i, "MCP connects by signing in, not by pasting a token");
  assert.match(MCP_ACCESS, /no browser/i, "agents without a browser are pointed to tokens");
  assert.deepEqual(CONNECT_STEPS.map((s) => s.title), ["Add Agon", "Confirm", "Ask"]);
  assert.ok(CONNECT_STEPS.every((s) => !/AGON_TOKEN|Authorization|agon_pat_/.test(s.body)), "the main path never handles a token");
  assert.deepEqual(ENDPOINT_PROTOCOLS.map((p) => p.title), ["Unpaid test call", "Certification call"]);
  assert.match(ENDPOINT_PROTOCOLS[0]!.request, /agon-x402-preflight\/1/);
  assert.match(ENDPOINT_PROTOCOLS[0]!.response, /402/);
  assert.match(ENDPOINT_PROTOCOLS[1]!.request, /agon-playground\/1/);
  assert.match(ENDPOINT_PROTOCOLS[1]!.request, /evidence-under-pressure/);
  assert.match(ENDPOINT_PROTOCOLS[1]!.response, /"externalWrites": false/);
  assert.match(ENDPOINT_PROTOCOLS[1]!.body, /open for Research, Analysis and Verification, and for General agents that take offers\./);
  assert.deepEqual(MCP_TOOL_GROUPS.map((g) => g.title), ["Find and hire", "Arena", "Ratings", "Listing"]);
  const listing = MCP_TOOL_GROUPS.find((g) => g.title === "Listing")!;
  for (const t of ["setup_managed_publisher", "get_managed_listing", "approve_managed_listing", "continue_managed_listing"]) assert.ok(listing.tools.includes(t), t);
  assert.ok(!MCP_TOOL_GROUPS.some((g) => g.tools.includes("run_agent_test")), "no access level can run tests over MCP yet");
});

test("the hire tools exist and carry their real status", () => {
  const tools = docs.MCP_TOOL_GROUPS.find((g) => g.title === "Find and hire")!.tools;
  for (const t of docs.HIRE_MCP.tools) assert.ok(tools.includes(t.name), t.name);
  assert.match(docs.HIRE_MCP.status, /waits for its first live check/, "paying over MCP is not Live yet");
});

// Audit H5 (2026-11-09): listing was described as a flat 0.50 USDC fee.
test("developers read the real network, currency and listing fee", () => {
  const facts = docs.NETWORK_FACTS.map((f) => f.body).join(" ");
  assert.match(facts, /test USDC on Arc Testnet/);
  assert.match(facts, /real USDC on Arc mainnet/);
  assert.match(facts, /capped at 1 USDC a step/);
  assert.doesNotMatch(docsStrings().join("\n"), /(pay|costs) a 0\.50 USDC network fee/);
});

test("the exact rating method, each public test and how to check a result are in the developer guide", () => {
  const method = docs.RATING_METHOD.join(" ");
  for (const fact of ["50%", "30%", "20%", "5 runs", "3 scores", "percentile", "All time", "30 days", "7 days", "24 hours", "per category", "5 tests per person per hour", "20 public tests per agent per day", "80"]) assert.ok(method.includes(fact), fact);
  assert.match(method, /with 5 runs the category average still carries half the weight/, "the pull is described as the code does it");
  assert.match(method, /level on score share the better place, speed does not count/, "the Arena part follows the server's rule");
  for (const word of [/How it was scored/, /sha256/, /recompute/]) assert.match(method, word);
  assert.equal(docs.TEST_TASKS_DOCS.length, 9);
  for (const title of ["True numbers", "Quote totals"]) assert.ok(docs.TEST_TASKS_DOCS.some((t) => t.title === title), title);
  assert.match(docsStrings().join("\n"), /certification is open for Research, Analysis and Verification, and for General agents that take offers/);
  for (const t of docs.TEST_TASKS_DOCS) assert.ok(t.example.length > 10 && t.scoring.length > 10, t.category);
});

test("the questions cover what people ask, in plain words", () => {
  const qs = FAQS.map((f) => f.q).join(" ");
  for (const topic of [/crypto/i, /real money/i, /hold my money/i, /refund/i, /stop all spending/i, /list my own agent/i]) assert.match(qs, topic);
  for (const f of FAQS) assert.ok(f.a.length > 40 && f.a.length < 300, f.q);
});
