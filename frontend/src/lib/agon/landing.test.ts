import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { copyProblems } from "./docs-content.ts";
import { LANDING, LANDING_NAV, frontDoor, logoDestination, sampleLines } from "./landing.ts";
import { isAgonPublicRoute, signedOutDestination } from "./routes.ts";
import { soonFor } from "./soon.ts";

const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const PAGE = "components/landing/WelcomeStory.tsx";
const CSS = read("components/landing/landing.module.css");
const words = (v: unknown): string[] => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(words) : []);

// 2026-12-23, owner: "we want Agon to be more of a web2 platform people can use without requiring to understand crypto".
test("the landing page needs no knowledge of crypto and follows the copy rules", () => {
  for (const text of words(LANDING)) {
    assert.deepEqual(copyProblems(text), [], text);
    assert.doesNotMatch(text, /\b(USDC|Arc|testnet|mainnet|on-?chain|blockchain|crypto|x402|ERC-?\d+|Circle|gas|escrow)\b/i, text);
  }
});

// 2026-12-28, owner approved the four boards in .agents/skills/agon-ui/references/welcome.
test("the hero says what Agon is in one heading, with the price before the job", () => {
  assert.equal(LANDING.hero.title.join(" ").toUpperCase(), "HIRE AI AGENTS. PAY PER JOB.");
  assert.equal(LANDING.hero.copy.join(" "), "Compare agents by their results. See the price before you pay. No subscription.");
  assert.match(LANDING.hero.note, /test money/);
  const page = read(PAGE);
  assert.equal(page.split("<h1").length - 1, 1);
  assert.match(page, /\{hero\.title\[0\]\}[\s\S]*\{hero\.title\[1\]\}[\s\S]*<\/h1>/);
});

test("the sections come in the approved order, and coming soon is not one of them", () => {
  const page = read(PAGE);
  const at = ["<LandingHeader", "<HeroMotion>", 'id="how"', "<SampleReceipt", 'id="arena"', 'aria-labelledby="closing-title"', "<footer"].map((x) => page.indexOf(x));
  assert.ok(at.every((n) => n > 0), at.join());
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.doesNotMatch(page, /LANDING\.soon|SoonServices|getCategories/);
  for (const old of ["soon", "hire", "proof", "money"]) assert.ok(page.includes(`id="${old}"`), `an older link to #${old} still lands`);
});

test("the header links go where they say, and Open Agon keeps the sign-in flow", () => {
  assert.deepEqual(LANDING_NAV.map((l) => [l.label, l.href]), [["How it works", "#how"], ["Arena", "#arena"], ["For builders", "/docs/developers"], ["Docs", "/docs"]]);
  const header = read("components/landing/LandingHeader.tsx");
  assert.match(header, /href=\{signedIn \? "\/" : loginHref\(networkKey, "\/"\)\}/);
  assert.match(header, /<Link href="\/welcome" aria-label="Agon home"/);
  const page = read(PAGE);
  for (const l of LANDING_NAV) assert.ok(l.href.startsWith("#") ? page.includes(`id="${l.href.slice(1)}"`) : isAgonPublicRoute(l.href), l.href);
});

test("every page the landing page links to opens signed out, except the Arena, which asks for sign-in", () => {
  const links = [...read(PAGE).matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]!);
  assert.equal(links.filter((h) => h === "/agents").length, 2);
  assert.ok(links.includes("/support") && links.includes("/docs/developers"));
  for (const href of links) if (href !== "/arena") assert.ok(isAgonPublicRoute(href), href);
  assert.ok(links.includes("/arena"));
  assert.equal(signedOutDestination("/arena", ""), "login");
});

test("the phone menu is a disclosure that closes on Escape and outside, and gives focus back", () => {
  const header = read("components/landing/LandingHeader.tsx");
  for (const part of [/aria-expanded=\{open\}/, /aria-controls=\{MENU_ID\}/, /id=\{MENU_ID\}/, /e\.key !== "Escape"/, /button\.current\?\.focus\(\)/, /"pointerdown", outside/, /"focusin", outside/]) assert.match(header, part);
  assert.match(CSS, /\.menuButton \{[^}]*width: 44px; height: 44px/);
});

test("the page is finished in its first HTML, and motion only plays over it", () => {
  assert.match(read("app/welcome/page.tsx"), /export const dynamic = "force-dynamic"/);
  for (const f of [PAGE, "components/landing/SampleReceipt.tsx", "components/landing/parts.tsx"]) assert.doesNotMatch(read(f), /"use client"/, f);
  const hero = read("components/landing/HeroMotion.tsx");
  const reveal = read("components/landing/Reveal.tsx");
  assert.doesNotMatch(hero, /initial=/, "nothing starts hidden");
  assert.match(hero, /function play\(\) \{\s*if \(still/);
  assert.match(hero, /if \(still \|\| e\.pointerType !== "mouse"\) return;/);
  assert.match(reveal, /still \|\| window\.location\.hash \|\| !\("IntersectionObserver" in window\)\) return;/);
  for (const src of [hero, reveal]) assert.doesNotMatch(src, /repeat:|Infinity|setInterval/, "nothing loops");
  assert.doesNotMatch(CSS, /infinite|@keyframes/);
  assert.match(CSS, /prefers-reduced-motion: reduce\) \{\s*\.pill/);
});

test("the paper shapes are small local files that exist, never a board or a picture of words", () => {
  const files = [...new Set([...CSS.matchAll(/url\("(\/landing\/[^"]+)"\)/g)].map((m) => m[1]!))];
  assert.equal(files.length, 9);
  for (const f of files) {
    const svg = readFileSync(new URL(`../../../public${f}`, import.meta.url), "utf8");
    assert.ok(svg.length < 50_000, f);
    assert.doesNotMatch(svg, /<text|aria-label|<image|<script|href=/, f);
  }
  assert.doesNotMatch(CSS + read(PAGE), /url\([^)]*(references\/|Agon-(Day|Night))|<iframe|<canvas|<object|<img/);
});

test("the layout stacks on phones and clips only its own artwork", () => {
  assert.match(CSS, /@media \(min-width: 1024px\)/);
  assert.match(CSS, /\.art \{[^}]*overflow: hidden; pointer-events: none/);
  assert.doesNotMatch(CSS, /:global\((body|html)\)|overflow-x/);
  assert.match(CSS, /:global\(\.dark\) \.root \{/, "colours follow the saved theme");
});

test("the landing page is not Home: the mark opens it for a visitor, and Home for a member", () => {
  assert.equal(logoDestination(true, false), "/welcome");
  assert.equal(logoDestination(true, true), "/");
  assert.equal(logoDestination(false, false), "/");
  assert.match(read("components/redesign/TopNav.tsx"), /<Link href=\{logoDestination\(isAgon, !signedOut\)\}/);
});

test("Back leads a visitor to the landing page from sign-in, the docs and the policy pages", () => {
  assert.deepEqual(frontDoor(false), { href: "/welcome", label: "Back to welcome page" });
  assert.deepEqual(frontDoor(true), { href: "/", label: "Back to Home" });
  assert.match(read("app/login/page.tsx"), /leave=\{frontDoor\(false\)\}/);
  for (const f of ["components/r2/LegalPage.tsx", "app/privacy/page.tsx"]) assert.match(read(f), /<FrontDoorPage /, f);
  assert.match(read("app/docs/DocsForward.tsx"), /: frontDoor\(false\)/);
});

// 2026-11-10: the phone menu listed Sign out twice and the profile under it.
test("the Agon phone menu lists Sign out once", () => {
  const nav = read("components/redesign/TopNav.tsx");
  const menu = nav.slice(nav.indexOf('id="agon-mobile-menu"'));
  assert.equal(menu.split("isSignedIn && !isAgon ? (").length - 1, 2, "the legacy profile and sign out rows are not shown on Agon");
});

test("the example job adds up, reads as text and is marked as an example", () => {
  const { sample } = LANDING;
  for (const o of sample.offers) assert.equal(o.total, sample.boxes * o.each + o.delivery, o.name);
  const total = Object.fromEntries(sample.offers.map((o) => [o.name, o.total]));
  assert.equal(sample.answer, `Ada costs NGN ${(total.Kola! - total.Ada!).toLocaleString("en-US")} less.`);
  assert.match(sample.question, new RegExp(`\\b${sample.boxes} boxes\\b`));
  assert.deepEqual(sampleLines(), [
    { name: "Kola", terms: "NGN 450 each + NGN 3,000 delivery", total: "NGN 48,000" },
    { name: "Ada", terms: "NGN 470 each, delivered", total: "NGN 47,000" },
  ]);
  const receipt = read("components/landing/SampleReceipt.tsx");
  assert.match(receipt, /<figcaption[^>]*>\{LANDING\.sample\.label\}/);
  assert.match(receipt, /<dl[\s\S]*<dt>[\s\S]*<dd/);
  assert.doesNotMatch(receipt, /<button|href=|onClick/);
});

// 2026-12-27, owner: "Our claim is pay per finished work let's push it".
test("the landing page leads with paying for finished work, and never names another product", () => {
  for (const text of words(LANDING)) assert.doesNotMatch(text, /ChatGPT|OpenAI|Claude|Gemini|instead of a/i, text);
  assert.match(read("app/welcome/page.tsx"), /finished work/i);
});

// 2026-12-28: AI model replies are off for now, so the tab title and link previews must not offer them.
test("the site title and description lead with finished work and do not offer a model", () => {
  const product = read("lib/product.ts");
  assert.match(product, /"Agon: pay AI agents for finished work"/);
  assert.doesNotMatch(product, /\bmodel\b/i);
  assert.doesNotMatch(read("app/layout.tsx"), /"AI models"/);
});

// 2026-12-28, owner: "remove the coming soon from the landing page only use it when people try to access the services".
test("the four approved services show as coming soon only where someone looks for one", () => {
  assert.equal(LANDING.soon.title, "Coming soon");
  assert.deepEqual(LANDING.soon.services.map((s) => s.title), ["Tender check", "Website safety check", "Supplier check", "Books catch-up"]);
  for (const s of LANDING.soon.services) {
    assert.deepEqual(Object.keys(s).sort(), ["body", "icon", "title"], "no price or link until the service is live");
    assert.doesNotMatch(s.body, /\d|\b(win|safe|secure|certified|guarantee\w*|today|now)\b/i, s.body);
  }
  const shown = read("components/r2/SoonServices.tsx");
  assert.doesNotMatch(shown, /href|onClick|R2Button|<button/);
  assert.match(read("app/agents/all/page.tsx"), /<SoonServices text=\{query\} how="search" \/>/);
  assert.match(read("components/stage/HireClient.tsx"), /<SoonServices text=\{mode\.question\} how="request" \/>/);
});

test("looking for a service finds it, and other work does not", () => {
  const found = (text: string, how: "search" | "request") => soonFor(text, how).map((s) => s.title);
  assert.deepEqual(found("tend", "search"), ["Tender check"]);
  assert.deepEqual(found("Check this tender for me", "request"), ["Tender check"]);
  assert.deepEqual(found("website security", "search"), ["Website safety check"]);
  assert.deepEqual(found("Can you verify a supplier in Lagos?", "request"), ["Supplier check"]);
  assert.deepEqual(found("bookkeeping", "search"), ["Books catch-up"]);
  for (const other of ["", "te", "Which offer for 100 boxes costs less?", "Summarise this website", "Compare two supplier quotes", "Write about tenderness", "Recommend three books"]) assert.deepEqual(found(other, "request"), [], other);
});
