import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import { adminCall, adminTrouble, agoText, contractTime, listingTitle, plainCode, railName, shortCode } from "./admin.ts";
import { draftFor, isOpenTicket, staffAuthor, ticketStatus } from "./support-staff.ts";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("machine words, codes and ages are readable", () => {
  assert.equal(plainCode("agon_verify_listing"), "Verify listing");
  assert.equal(plainCode("evidence_ready"), "Evidence ready");
  assert.equal(plainCode("createJob"), "Create job");
  assert.equal(railName("X402"), "Pay per use");
  assert.equal(contractTime("0"), "Not set");
  assert.equal(contractTime("1766620800"), new Date(1766620800000).toLocaleString());
  assert.equal(listingTitle({ agentId: "7", manifest: { body: { name: " Quotes " } } }), "Quotes");
  assert.equal(listingTitle({ agentId: "7", manifest: { body: null } }), "Agent 7");
  assert.equal(shortCode("0x1111111111111111111111111111111111111111"), "0x1111...1111");
  assert.equal(shortCode("12"), "12");
  assert.equal(agoText(1), "1 second ago");
  assert.equal(agoText(120), "2 minutes ago");
  assert.equal(agoText(7200), "2 hours ago");
});

test("an admin call sends the key in its header only, and says what went wrong", async () => {
  const real = globalThis.fetch;
  const seen: { url: string; init: RequestInit }[] = [];
  let answer = new Response(JSON.stringify({ ok: true }));
  globalThis.fetch = (async (url: string, init: RequestInit) => { seen.push({ url, init }); return answer; }) as unknown as typeof fetch;
  try {
    await adminCall("secret-key", "/admin/overview");
    assert.equal(seen[0]!.init.method, "GET");
    assert.equal((seen[0]!.init.headers as Record<string, string>)["x-admin-token"], "secret-key");
    assert.doesNotMatch(seen[0]!.url, /secret-key/);
    answer = new Response("{}", { status: 401 });
    await assert.rejects(adminCall("bad", "/admin/overview"), /That key does not open this/);
    answer = new Response(JSON.stringify({ error: "listing not found" }), { status: 404 });
    await assert.rejects(adminCall("k", "/admin/x", { a: 1 }), /Listing not found/);
    assert.equal(seen[2]!.init.method, "POST");
  } finally { globalThis.fetch = real; }
  assert.equal(adminTrouble(new TypeError("Failed to fetch"), "The server did not answer."), "The server did not answer.");
});

test("support tickets read in plain words and a draft stays with its ticket", () => {
  assert.equal(ticketStatus("waiting_user"), "Waiting for customer");
  assert.equal(ticketStatus("ai_triage"), "With the Agon guide");
  assert.equal(ticketStatus("something_new"), "Something new");
  assert.equal(isOpenTicket("resolved"), false);
  assert.equal(isOpenTicket("in_progress"), true);
  assert.equal(staffAuthor({ authorType: "staff", authorName: "Ada", visibility: "internal" }), "Ada, internal note");
  assert.equal(draftFor({ a: { text: "for a", internal: true } }, "b").text, "");
});

test("the team's screens wear the Agon look", () => {
  const files = [
    "app/admin/page.tsx", "app/support/admin/page.tsx", "app/support/admin/login/page.tsx", "app/support/admin/setup/page.tsx",
    ...readdirSync(new URL("../components/admin", import.meta.url)).map((f) => `components/admin/${f}`),
    ...["SupportAdminWorkspace", "SupportStaffLogin", "SupportStaffSetup"].map((f) => `components/support/${f}.tsx`),
    ...["AgonAdminConsole", "AgonOperationsAlertsPanel", "AgonLiveJobsPanel", "AgonSyndicatePrizeIntentPanel", "ProtocolActions", "X402CallIntentPanel", "X402ExecutionReview", "X402AuthorizationSigner"].map((f) => `components/agon/${f}.tsx`),
  ];
  for (const f of files) assert.doesNotMatch(read(f), /font-(mono|stencil|display)|\buppercase\b|tracking-\[0?\.1|BracketedCell|TagButton|var\(--(ok|err|warn|hairline)|window\.confirm|—/, f);
});

test("ArcRun's contest tools load on ArcRun builds only", () => {
  const page = read("app/admin/page.tsx");
  assert.match(page, /!IS_AGON_DEPLOYMENT \|\| !ARCRUN_TABS\.has\(t\.id\)/);
  assert.match(page, /ArcRunTabs/);
});
