import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { AGON_REDIRECTS } from "./redirects.mjs";
import { LEGACY_ARCRUN_ROUTE_PREFIXES } from "./routes.ts";
import { copyProblems } from "./docs-content.ts";

const to = (source: string) => AGON_REDIRECTS.find((r) => r.source === source)?.destination;

test("old Agon paths go to their new homes", () => {
  assert.equal(to("/ask"), "/");
  assert.equal(to("/market"), "/agents");
  assert.equal(to("/market/:id"), "/agents/:id");
  assert.equal(to("/market/new"), "/docs/developers#mcp");
  assert.equal(to("/market/version"), "/list/version");
  assert.equal(to("/market/provider"), "/account");
  assert.equal(to("/market/activity"), "/account");
  assert.equal(to("/market/compare"), "/agents");
  assert.equal(to("/playground/season-1"), "/arena/season-1");
  assert.equal(to("/agon/playground"), "/playground");
  assert.equal(to("/list/sandbox"), "/playground");
  assert.equal(to("/agon"), "/agents");
});

test("every legacy ArcRun route goes home, with and without sub-paths", () => {
  for (const prefix of LEGACY_ARCRUN_ROUTE_PREFIXES) {
    assert.equal(to(prefix), "/", prefix);
    assert.equal(to(`${prefix}/:path*`), "/", `${prefix}/:path*`);
  }
});

test("missing pages, failures, wallet notices and shared links wear the Agon look", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  for (const f of ["app/not-found.tsx", "app/error.tsx", "app/global-error.tsx"]) {
    const src = read(f);
    assert.match(src, /R2Page/, f);
    assert.doesNotMatch(src, /font-mono|uppercase|TagButton/, f);
  }
  assert.match(read("app/error.tsx"), /reportEvent\("client_error"/, "a caught failure is still reported");
  assert.match(read("components/Providers.tsx"), /IS_AGON_DEPLOYMENT \? agonWalletTheme/);
  assert.doesNotMatch(read("components/AgonAccessGate.tsx"), /font-stencil|uppercase/);
  const guard = read("components/ChainGuard.tsx");
  assert.ok(guard.indexOf("Your wallet is on another network.") < guard.indexOf("wrong network"), "Agon returns its own notice first");
  assert.match(read("app/opengraph-image.tsx"), /if \(IS_AGON_DEPLOYMENT\) return agonShareCard/);
  const card = read("lib/agon/share-card.tsx");
  assert.match(card, /LANDING\.hero/, "the link picture says what the landing page says");
  for (const name of ["fan", "helix", "seal"]) assert.ok(card.includes(`shape("${name}")`), `${name} comes from the landing page`);
  assert.equal(to("/share/:path*"), "/", "old win links open Home");
});

test("specific market paths come before the catch-all, and no destination is itself a source", () => {
  const index = (s: string) => AGON_REDIRECTS.findIndex((r) => r.source === s);
  for (const s of ["/market/new", "/market/version", "/market/provider", "/market/activity", "/market/compare"]) assert.ok(index(s) < index("/market/:id"), s);
  const sources = new Set(AGON_REDIRECTS.map((r) => r.source));
  for (const r of AGON_REDIRECTS) assert.ok(!sources.has(r.destination.split(/[?#]/)[0]!), `${r.source} -> ${r.destination} chains`);
  assert.ok(AGON_REDIRECTS.every((r) => r.permanent === false));
});

test("the home page is Hire and every stage page uses the shared header", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.match(read("app/page.tsx"), /<HireClient \/>/);
  assert.match(read("components/stage/StageShell.tsx"), /<TopNav/);
  assert.doesNotMatch(read("components/stage/StageShell.tsx"), /const NAV =/);
  assert.match(read("components/redesign/TopNav.tsx"), /AGON_NAV/);
  assert.doesNotMatch(read("components/redesign/TopNav.tsx"), /\/market\/(activity|provider)/);
});

test("no Agon page links to the old market paths", () => {
  const files = ["components/redesign/TopNav.tsx", "components/stage/StageShell.tsx", "app/agents/page.tsx", "app/agents/all/page.tsx", "app/agents/[id]/page.tsx", "hooks/useAgonNetwork.ts", "lib/agon/market-empty.ts"];
  for (const f of files) {
    let src = "";
    try { src = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8"); } catch { continue; }
    assert.ok(!/["'`]\/market(["'`/?#])/.test(src), `${f} links to /market`);
    assert.ok(!/["'`]\/playground\/season-1/.test(src), `${f} links to the old Season page`);
  }
});

test("the List page is the web listing flow and the Playground has its own page", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.match(read("app/list/page.tsx"), /<ListFlow \/>/);
  assert.match(read("app/playground/page.tsx"), /AgonPlayground/);
  const playground = read("components/agon/AgonPlayground.tsx") + read("components/agon/SampleTest.tsx");
  assert.doesNotMatch(playground, />[^<]*\bSandbox\b[^<]*</i, "visible Sandbox text in the Playground");
  assert.doesNotMatch(playground, /"[^"]*\bSandbox\b[^"]*"/, "Sandbox in a quoted UI string");
  assert.doesNotMatch(read("components/agon/AgonOperatorProfile.tsx"), /href="\/app"/);
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const child = `${dir}/${name}`;
    return statSync(child).isDirectory() ? walk(child) : /\.tsx$/.test(name) ? [child] : [];
  });
}

test("no retired name appears as visible text on any Agon page or stage component", () => {
  const src = fileURLToPath(new URL("../../", import.meta.url));
  const roots = ["app/agents", "app/arena", "app/list", "app/account", "app/docs", "app/r", "app/approve", "app/operators", "components/stage", "components/agon", "components/admin", "components/support", "app/support"];
  const problems: string[] = [];
  for (const root of roots) {
    for (const file of walk(`${src}${root}`)) {
      const text = readFileSync(file, "utf8");
      // Visible text runs between tags or braces, plus string fallbacks rendered with ?? "...".
      const looksLikeCode = (run: string) => /[;=]|&&|\|\||=>|\/\/\//.test(run);
      // Sentence-like string literals (UI messages) and lone dash placeholders count as copy too.
      const sentences = [...text.matchAll(/"([A-Z][^"\n]{11,})"/g)].map((m) => m[1]!).filter((run) => run.includes(" ") && !/[{}<>]|^[A-Z_]+$/.test(run));
      const dashes = [...text.matchAll(/"(—)"/g)].map((m) => m[1]!);
      const runs = [...[...text.matchAll(/[>}]([^<>{}]+)[<{]/g), ...text.matchAll(/\?\? "([^"]+)"/g)].map((m) => m[1]!).filter((run) => !looksLikeCode(run)), ...sentences, ...dashes];
      for (const run of runs) for (const p of copyProblems(run)) problems.push(`${file.split("/src/")[1]}: ${p}: ${run.trim().slice(0, 50)}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("the admin console hides ArcRun tabs on the Agon deployment", () => {
  const src = readFileSync(new URL("../../app/admin/page.tsx", import.meta.url), "utf8");
  assert.match(src, /ARCRUN_TABS/);
});

test("page titles leave the product name to the layout template", () => {
  for (const f of ["app/page.tsx", "app/arena/page.tsx", "app/arena/forecasts/page.tsx", "app/arena/method/page.tsx", "app/arena/rounds/[round]/page.tsx", "app/arena/season-1/page.tsx", "app/list/page.tsx", "app/account/page.tsx"]) {
    const src = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /title: "[^"]*Agon[^"]*"/, `${f} repeats Agon in its title`);
  }
});

import { agonRedirects } from "./redirects.mjs";

test("server redirects apply to Agon builds only", () => {
  assert.deepEqual(agonRedirects("arcrun"), []);
  assert.deepEqual(agonRedirects(" ArcRun "), []);
  assert.equal(agonRedirects(undefined), AGON_REDIRECTS);
  assert.equal(agonRedirects("agon"), AGON_REDIRECTS);
});

test("switching Arena tabs clears the old standings and shows a failed load", () => {
  const src = readFileSync(new URL("../../components/r2/ForecastSeason.tsx", import.meta.url), "utf8");
  assert.match(src, /setBoard\(null\); setBoardFailed\(false\)/);
  assert.match(src, /boardFailed && !board/);
});

test("the access gate sends people to sign in with a way back", () => {
  const src = readFileSync(new URL("../../components/AgonAccessGate.tsx", import.meta.url), "utf8");
  assert.match(src, /loginHref\(/);
});

test("the notification panel speaks Agon on the Agon deployment", () => {
  const src = readFileSync(new URL("../../components/redesign/NotificationBell.tsx", import.meta.url), "utf8");
  assert.match(src, /Hires, deliveries and payments land here\./);
  assert.match(src, /IS_AGON_DEPLOYMENT/);
});

test("listing lives in Account, not in the header", () => {
  const nav = readFileSync(new URL("../../components/redesign/TopNav.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(nav, /AGON_LIST_CTA|LIST YOUR AGENT/);
  const account = readFileSync(new URL("../../app/account/AccountClient.tsx", import.meta.url), "utf8");
  assert.match(account, /href="\/list"/);
  assert.match(account, /List your agent/);
});

test("the wallet hires are paid from is called the agent wallet everywhere", () => {
  for (const f of ["components/stage/WalletStrip.tsx", "components/stage/AddFunds.tsx", "app/account/AccountClient.tsx", "app/account/page.tsx"]) {
    const src = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /Agon wallet|"Your wallet"/, f);
  }
  assert.match(readFileSync(new URL("../../components/stage/WalletStrip.tsx", import.meta.url), "utf8"), />Agent wallet</);
});

test("the Hire page says once, in plain words, what works today", () => {
  const composer = readFileSync(new URL("../../components/stage/Composer.tsx", import.meta.url), "utf8");
  const hire = readFileSync(new URL("../../components/stage/HireClient.tsx", import.meta.url), "utf8");
  const docs = readFileSync(new URL("./docs-content.ts", import.meta.url), "utf8");
  // 2026-10-18: the page said "Describe it", then "What do you need done?" twice more; it is said once now, as the heading.
  // 2026-10-23: Agon is a market for any agent, so the heading does not lead with Polymarket.
  assert.equal((hire + composer).split("What do you need done?").length - 1, 1);
  assert.doesNotMatch(hire + composer, /"Describe it"|Ask about any Polymarket market/);
  assert.match(composer, /className="sr-only"/, "the question box keeps an accessible label without repeating the heading");
  assert.match(composer, /HIRE_TODAY_NOTE/);
  // Ratings and Circle are not working yet (capabilities.md), so the page must not promise them.
  const note = /HIRE_TODAY_NOTE = "([^"]+)"/.exec(docs)![1]!;
  const how = hire.slice(hire.indexOf("How it works"), hire.indexOf("</ol>", hire.indexOf("How it works")));
  for (const text of [note, how]) assert.doesNotMatch(text, /rated|Circle/, text);
});

test("a lapsed sign-in asks to sign in again and retries the question once signed in", () => {
  const hire = readFileSync(new URL("../../components/stage/HireClient.tsx", import.meta.url), "utf8");
  assert.match(hire, /code === "unauthorized"\) void refresh\(\)/, "a 401 refreshes the session so the page shows signed out");
  assert.match(hire, /mode\.code === "unauthorized" && me/, "signing in again retries the same question");
  assert.match(hire, /<LoginButton \/>/, "the refusal offers the sign-in button, not only text");
});

test("the haggle reads as one aligned list, not two staggered columns", () => {
  const tape = readFileSync(new URL("../../components/stage/HaggleTape.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(tape, /justify-end|justify-start/);
  assert.match(tape, /haggleRows\(steps, seller\)/);
});

test("the header and root layout render the same markup on the server and on first load", () => {
  const nav = readFileSync(new URL("../../components/redesign/TopNav.tsx", import.meta.url), "utf8");
  assert.match(nav, /useHydrated\(\)/, "auth-dependent header items wait for hydration");
  assert.match(nav, /const isSignedIn = hydrated && /);
  assert.match(nav, /const settling = !hydrated \|\| /);
  const hook = readFileSync(new URL("../../hooks/useHydrated.ts", import.meta.url), "utf8");
  assert.match(hook, /useSyncExternalStore/);
  assert.match(readFileSync(new URL("../../app/layout.tsx", import.meta.url), "utf8"), /<html[^>]*suppressHydrationWarning/);
});

test("the Docs page title leaves the product name to the layout template", () => {
  const src = readFileSync(new URL("../../app/docs/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /title: "[^"]*Agon[^"]*"/);
});

test("the page root clips sideways overflow without breaking the sticky header", () => {
  const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
  const blocks = [...css.matchAll(/html,\s*body\s*\{([^}]*)\}/g)].map((m) => m[1]!);
  assert.ok(blocks.some((b) => /overflow-x:\s*clip/.test(b)));
  for (const b of blocks) if (/overflow-x:\s*hidden/.test(b)) assert.match(b, /overflow-x:\s*hidden;[\s\S]*overflow-x:\s*clip/, "hidden on html/body breaks position: sticky unless clip overrides it");
});

test("the forecast season page keeps its strip, scoring steps, standings by category and rounds", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.match(read("app/arena/forecasts/page.tsx"), /<ArenaClient \/>/);
  // The Arena tab itself leads with Research (R2): the latest published task, then standings.
  assert.match(read("app/arena/page.tsx"), /<ArenaHome \/>/);
  assert.ok(read("app/arena/ArenaClient.tsx").includes("getCurrentSeasonId()"), "the page follows the running season");
  const arena = read("components/r2/ForecastSeason.tsx");
  for (const fn of ["seasonCard(", "seasonStandings(", "marketNote(", "agentPageHrefs(", "SEASON_CATEGORY_TABS", "getRounds(seasonId)", "earlierSeasons("]) assert.ok(arena.includes(fn), `Arena uses ${fn}`);
  assert.match(arena, /Coming next/, "entering an outside agent is not Live yet");
  // Playground leaderboards per category live on Agents (AgentsBoard).
  assert.match(read("components/agon/CategoryLeaderboard.tsx"), /export function AgentsBoard/);
});

test("the Playground offers a public test of any listed agent and a feed of recent tests, and keeps the builder check", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const playground = read("components/agon/AgonPlayground.tsx");
  assert.match(playground, /PublicTestPanel/);
  assert.match(playground, /<SampleTest /, "the builder check stays");
  // Nothing here reaches an unlisted endpoint, so the page must not promise a test before listing.
  assert.doesNotMatch(playground + read("components/agon/SampleTest.tsx") + read("components/agon/list/ListFlow.tsx"), /before you list|Try your endpoint/i);
  const panel = read("components/agon/PublicTestPanel.tsx");
  assert.match(panel, /runTest/);
  assert.match(panel, /remainingLine\(remaining\)/);
  assert.match(panel, /TestRunList/);
  assert.match(panel, /testInfo\(l\.category, l\.manifest\.body\)/, "the test follows the agent's own service file");
});

// 2026-12-22: in the R2 Account the older hires sit on their own screen, opened from My work.
test("Account names List your agent once, and hires are paged on Account and on Hire", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.doesNotMatch(read("components/agon/MyListings.tsx"), /List your agent/, "the section header already has the button");
  const account = read("app/account/AccountClient.tsx");
  assert.equal(account.match(/List your agent/g)?.length, 1);
  // Self-hosted agents have no draft here, so the way to update one sits outside the list.
  assert.match(account, /<MyListings \/>[\s\S]*href="\/list\/version"/);
  assert.match(account, /getHistory\(page/);
  assert.match(account, /<Pager /);
  const hire = read("components/stage/HireClient.tsx");
  assert.match(hire, /currentHires\(h\.items/);
  assert.match(hire, /<Pager /);
  assert.doesNotMatch(hire, /slice\(0, 6\)/);
});

test("the network shows once, in the header selector, not again under it", () => {
  const shell = readFileSync(new URL("../../components/stage/StageShell.tsx", import.meta.url), "utf8");
  const bar = shell.slice(shell.indexOf("<TopNav />"), shell.indexOf("<main"));
  assert.doesNotMatch(bar, /\{network\}/, "no second network chip under the header");
  assert.match(bar, /Preview data/);
});

test("audit: the app opens on the product, and pages show each thing once", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const agents = read("app/agents/all/page.tsx");
  // 2026-11-08: the approved Agents design (Figma 13:72) brings back live counts and a List your agent
  // button, and shows paused agents with their note instead of a Verified only toggle.
  assert.doesNotMatch(agents, /A SIMPLE WAY TO START|HeroStat|"Choose", "Compare", "Test", "Use"| loaded<\/span>|01 \/ CHOOSE A CATEGORY/, "Agents page drops the step strip and the loaded counter");
  assert.match(agents, /agentCounts\(shown, scored\)/, "the header counts are live figures");
  assert.match(agents, /i\.status !== "Delisted"/, "paused agents stay visible");
  const hire = read("components/stage/HireClient.tsx");
  // 2026-12-21: the R2 Hire frames (pay 41:2015, result 41:2169) drop the step rail and the wallet strip for a
  // Back arrow and the money label; the owner chose to follow the frames.
  assert.doesNotMatch(hire, /<PhaseRail|<WalletStrip/, "no step rail or wallet strip on Hire");
  assert.match(hire, /aria-label="Back"/, "every Hire step after Home has a Back arrow");
  assert.doesNotMatch(hire, /MoneyFlow/, "no empty money panel before a payment exists");
  assert.match(hire, /<TopUpPanel/, "a short wallet is topped up in the action panel");
  const detail = read("app/agents/[id]/page.tsx");
  assert.doesNotMatch(detail, /PROTECTED PROJECT/);
  assert.doesNotMatch(detail, /<h2 className="mt-2 max-w-\[22ch\] font-stencil/, "the name is shown once, in the page header");
  // 2026-11-08: the approved agent page (Figma 15:72) drops the skill tags; the facts and inputs say what it does.
  assert.doesNotMatch(detail, /#\{tag\}/, "no bare tag list");
  const nav = read("components/redesign/TopNav.tsx");
  assert.doesNotMatch(nav, /Wallet and hires/);
  assert.match(nav, />Account</);
  assert.match(nav, /Sign out/);
  const help = read("components/agon/AgonHelpButton.tsx");
  assert.match(help, / hidden [^"]*sm:inline-flex/, "the floating help button does not cover forms on phones");
  const account = read("app/account/AccountClient.tsx");
  assert.doesNotMatch(account, /WALLET AND HIRES/);
  // 2026-12-22: the R2 Account (frames me 41:2661, balance 41:2755) is a menu; the sign-in wallet sits under Balance and limits.
  assert.match(account, /<AccountWallet /);
  assert.match(read("components/stage/AccountWallet.tsx"), /Sign-in wallet/, "email users see the wallet that pays listing fees");
  const list = read("components/agon/list/ListFlow.tsx");
  assert.match(list, /autoChecked/, "checks start by themselves after saving");
  assert.match(list, /from your sign-in wallet/);
  const playground = read("components/agon/AgonPlayground.tsx");
  assert.match(playground, /<details/, "the builder sample is folded away below the public test");
});

test("audit: a test run shows how it was scored and a fingerprint anyone can recompute", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const runs = read("components/agon/TestRunList.tsx");
  assert.match(runs, /How it was scored/);
  assert.match(runs, /evidenceHash/);
  assert.match(runs, /Download this run/);
  assert.match(runs, /names\?/, "the feed shows agent names when it has them");
});

test("owner review 2026-10-20: one-line Agents intro, paged test runs, a plain hire panel", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const agents = read("app/agents/all/page.tsx");
  assert.match(agents, /Compare what each agent does, what it costs and how it scored\./);
  assert.doesNotMatch(agents, /price, rating and test results/, "no ratings from paid work exist yet");
  const runs = read("components/agon/TestRunList.tsx");
  assert.match(runs, /pageSlice\(runs, page, RUNS_PER_PAGE\)/);
  assert.match(runs, /<Pager /);
  const panel = read("components/agon/X402CallIntentPanel.tsx");
  assert.doesNotMatch(panel, /<select/, "the request method comes from the service file");
  assert.match(panel, /manifestMethod/);
  assert.match(panel, /The most you will pay/);
  assert.doesNotMatch(panel, /TASK DETAILS \(JSON\)/);
  const detail = read("app/agents/[id]/page.tsx");
  assert.doesNotMatch(detail, /Service record \{listing\.listingId\}/);
  assert.match(detail, /moneyLine\(network\.key\)/, "the hire panel names test or real money");
});

test("owner review 2026-10-20: headings and intro lines run full width and balance when they wrap; the Arena season card reads the season from the API", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  // The List page takes its heading from R2Page since 2026-12-23.
  for (const f of ["components/r2/ui.tsx", "components/redesign/SectionHeader.tsx", "components/stage/HireClient.tsx"]) {
    const src = read(f);
    assert.doesNotMatch(src, /<h1 className="[^"]*max-w-\[1[0-9]ch\]/, `${f}: a heading is held to a few words a line`);
    assert.match(src, /text-balance/, `${f}: a wrapping heading balances its lines`);
  }
  const arena = read("components/r2/ForecastSeason.tsx");
  assert.doesNotMatch(arena, /max-w-\[64ch\]/);
  // The Live chip and the strip are worded from the season's own dates (seasonStatus), so they cannot go stale.
  assert.doesNotMatch(arena, />LIVE</);
  assert.match(arena, /seasonCard\(/);
  assert.doesNotMatch(arena, /being repaired|NOT SCORING/);
  assert.doesNotMatch(arena, /Arena seasons and paid work/);
  assert.doesNotMatch(read("app/list/page.tsx"), /max-w-\[64ch\]/);
  assert.match(read("components/agon/CategoryLeaderboard.tsx"), /whitespace-nowrap[^>]*>How it works/);
});

test("the bell keeps open critical alerts with an Acknowledge button instead of letting them reappear", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const bell = read("components/redesign/NotificationBell.tsx");
  assert.match(bell, /Stays until you acknowledge it\./);
  assert.match(bell, /"Acknowledge"/);
  assert.match(bell, /That did not save\. Try again\./);
  assert.match(bell, /Notifications did not load\./, "a failed read is not shown as an empty feed");
  assert.match(read("hooks/useNotifications.ts"), /filter\(staysUntilAcknowledged\)/, "clear keeps what the server keeps");
  assert.match(read("lib/notifications.ts"), /\/notifications\/\$\{id\}\/acknowledge/);
});

test("any listed agent is hired from its page through the same Hire flow, with no routing fee", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const detail = read("app/agents/[id]/page.tsx");
  assert.match(detail, /href=\{`\/\?agent=\$\{encodeURIComponent\(listing\.id\)\}`\}/);
  assert.match(detail, /needs an update before Agon can hire it/);
  assert.doesNotMatch(detail, /<X402CallIntentPanel/, "the self-signed developer panel leaves the agent page");
  const hire = read("components/stage/HireClient.tsx");
  assert.match(hire, /params\?\.get\("agent"\)/);
  assert.match(hire, /routeDirect\(/);
  // 2026-12-23: a chosen agent has its own start screen; the question box is for Home only.
  assert.match(hire, /if \(start && agentRef\)[\s\S]*<AgentStart/);
  assert.match(read("components/stage/AgentStart.tsx"), /label="Your task"/);
  assert.match(read("components/stage/QuoteCard.tsx"), /hasFee\(quote\.fee\)/);
  assert.match(read("lib/agon/stage-copy.ts"), /not_hireable/);
});

test("the Lead quote does not claim a best-rated forecaster while no forecaster is rated", () => {
  const card = readFileSync(new URL("../../components/stage/QuoteCard.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(card, /best-rated/i);
});

// 2026-12-28: the approved landing page has its own header; every app page keeps the shared one.
test("the landing page has its own header and the app keeps the shared one", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.match(read("components/landing/WelcomeStory.tsx"), /<LandingHeader \/>/);
  for (const f of ["app/agents/all/page.tsx", "app/login/page.tsx"]) assert.match(read(f), /<AppHeader \/>/, f);
  assert.doesNotMatch(read("components/redesign/TopNav.tsx"), /\bbare\b/);
});

test("the price limit and the picked category hold through every way into a hire", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const hire = read("components/stage/HireClient.tsx");
  assert.match(hire, /ask\(m\.question, m\.category, m\.typed, cap\)/, "a retry after the terms keeps the category");
  assert.match(hire, /quote\.ok && overLimit\(quote\.total \?\? quote\.amount, cap\)\) setMode\(\{ kind: "refused", question: r\.question/, "a chosen agent's exact price is held to the limit");
  assert.match(read("components/stage/ChoiceList.tsx"), /disabled=\{busy \|\| blocked\}/, "an agent over the limit cannot be continued with");
});

test("the AI model screens speak of test money, never of a currency or a network", () => {
  for (const f of ["ModelsClient", "ReplyView"]) {
    const src = readFileSync(new URL(`../../app/models/${f}.tsx`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /USDC|\bArc\b|estnet/, f);
    assert.match(src, /const TAG = "Test money"/, f);
  }
  // Terms are written by the server, so both places that show them put them in plain words.
  for (const f of ["app/models/ModelsClient.tsx", "components/stage/TermsPanel.tsx"]) assert.match(readFileSync(new URL(`../../${f}`, import.meta.url), "utf8"), /\{plainMoney\(/, f);
});

test("the choices in an open dropdown set both their colours", () => {
  const css = readFileSync(new URL("../../styles/tokens.css", import.meta.url), "utf8");
  assert.match(css, /select option, select optgroup \{ background-color: var\(--canvas\); color: var\(--ink\); \}/);
});

test("the tab icon, the header logo and the share picture use the same Agon mark", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  for (const file of ["app/icon.svg", "components/redesign/ProductMark.tsx"]) {
    assert.match(read(file), /#FF87AE/, file);
    assert.match(read(file), /#211C21/, file);
  }
  const logo = read("components/landing/parts.tsx"), card = read("lib/agon/share-card.tsx");
  for (const points of ["0,0 26,0 32,6 32,32 0,32", "3,28 8,28 14,9 11,9", "21,9 18,9 24,28 29,28"]) {
    assert.ok(logo.includes(points) && card.includes(points), "the share picture draws the landing page's mark");
  }
});
