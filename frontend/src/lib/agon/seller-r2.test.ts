import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { isWalletAddress, readCatalog, sellerListings, sellerName } from "./seller-r2.ts";
import type { AgonListing } from "./types.ts";

const A = `0x${"aB".repeat(20)}`;
const listing = (id: string, over: Partial<AgonListing> = {}) => ({ id, providerSnapshot: A.toLowerCase(), status: "Listed", risk: { unverified: false, warning: null, quarantineReason: null }, ...over }) as AgonListing;

test("a seller is shown under the name they chose, or none", () => {
  const p = { xHandle: "ada", discordUsername: "ada#1" };
  assert.equal(sellerName({ ...p, identityMode: "auto" }), "@ada");
  assert.equal(sellerName({ ...p, xHandle: null, identityMode: "auto" }), "ada#1");
  assert.equal(sellerName({ ...p, identityMode: "discord" }), "ada#1");
  assert.equal(sellerName({ ...p, identityMode: "wallet" }), null);
  assert.equal(sellerName({ ...p, identityMode: "custom" }), null);
  assert.equal(sellerName(null), null);
});

test("only the seller's own visible listings are kept, whatever the letter case", () => {
  const items = [listing("1"), listing("2", { providerSnapshot: `0x${"1".repeat(40)}` }), listing("3", { status: "Delisted" }), listing("4", { risk: { unverified: false, warning: null, quarantineReason: "held" } })];
  assert.deepEqual(sellerListings(items, A).map((l) => l.id), ["1"]);
  assert.ok(isWalletAddress(A));
  for (const bad of ["", "0x12", "kestrel", `${A}0`]) assert.equal(isWalletAddress(bad), false, bad);
});

test("the catalog is read to its end, and a failed page is never a short list", async () => {
  const pages: Record<string, { items: AgonListing[]; nextCursor: string | null }> = { "": { items: [listing("1")], nextCursor: "b" }, b: { items: [listing("2")], nextCursor: null } };
  assert.deepEqual((await readCatalog(async (c) => pages[c ?? ""]!)).map((l) => l.id), ["1", "2"]);
  await assert.rejects(readCatalog(async (c) => { if (c) throw new Error("down"); return pages[""]!; }));
  await assert.rejects(readCatalog(async () => pages[""]!, 3));
});

test("the seller page shows no ArcRun ranks, and keeps the wallet address folded", () => {
  const src = readFileSync(new URL("../../components/agon/AgonOperatorProfile.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /Robot|Tier|reputation|fetchAgents|formatUsdcString/i);
  assert.ok(src.indexOf("{address}</p>") > src.indexOf("Technical details"));
});

test("Privacy covers what Agon stores and names who else sees it", () => {
  const src = readFileSync(new URL("../../app/privacy/page.tsx", import.meta.url), "utf8");
  for (const t of ["Circle", "Resend", "Telegram", "Anthropic", "Amazon Bedrock", "OpenRouter", "Polymarket", "An AI model may answer support", "can see the wallet that paid", "support", "cannot be removed", "practice"]) assert.ok(src.includes(t), t);
});
