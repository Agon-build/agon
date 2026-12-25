import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { authorLabel, cleanReference, formProblems, MESSAGE_LIMIT, openAccess, statusView, supportLink, supportTrouble, withReference } from "./support-r2.ts";

test("every ticket status reads as a sentence, and only a closed one stops replies", () => {
  // The statuses in backend/src/support/routes.ts.
  for (const s of ["ai_triage", "open", "in_progress", "waiting_user", "resolved", "closed"]) {
    const v = statusView(s);
    assert.match(v.text, /\.$/, s);
    assert.equal(v.open, s !== "closed", s);
  }
});

test("the form names what is wrong before anything is sent", () => {
  assert.deepEqual(formProblems({ email: "a@b.co", subject: "Late", message: "ok" }), {});
  assert.deepEqual(Object.keys(formProblems({ email: "a@b", subject: " hi ", message: " " })), ["email", "subject", "message"]);
});

test("a reference is added once, fits the limit, and odd values are dropped", () => {
  assert.equal(cleanReference("0xabc123"), "0xabc123");
  assert.equal(cleanReference("<script>"), null);
  assert.equal(cleanReference(null), null);
  assert.equal(withReference(" No answer ", "0xabc123"), "No answer\n\nReference: 0xabc123");
  assert.equal(withReference("0xabc123 failed", "0xabc123"), "0xabc123 failed");
  const long = withReference("x".repeat(MESSAGE_LIMIT), "0xabc123");
  assert.equal(long.length, MESSAGE_LIMIT);
  assert.ok(long.endsWith("0xabc123"));
});

const TICKET = "3f0c2b1a-9d8e-4c7b-8a6f-5e4d3c2b1a09";
const KEY = "k3y_".repeat(10);

test("an emailed link carries its key after the hash, and a bell link has none", () => {
  assert.deepEqual(supportLink(`?ticket=${TICKET}`, `#key=${KEY}`), { ticketId: TICKET, key: KEY });
  assert.deepEqual(supportLink(`?network=arc-testnet&ticket=${TICKET.toUpperCase()}`, ""), { ticketId: TICKET, key: null });
  assert.equal(supportLink(`?ticket=${TICKET}`, "#key=<script>")!.key, null);
  assert.equal(supportLink("?ticket=../staff", `#key=${KEY}`), null);
  assert.equal(supportLink("?topic=payment", ""), null);
});

test("the address decides which conversation opens, and a kept token is reused only for its own", () => {
  const saved = { ticketId: TICKET, reference: "AGN-1", accessToken: "tab-token" };
  const other = "11111111-2222-4333-8444-555555555555";
  assert.equal(openAccess(null, saved), saved);
  assert.equal(openAccess(null, null), null);
  assert.equal(openAccess({ ticketId: TICKET, key: null }, saved), saved);
  assert.deepEqual(openAccess({ ticketId: TICKET, key: KEY }, saved), { ...saved, accessToken: KEY });
  assert.deepEqual(openAccess({ ticketId: other, key: null }, saved), { ticketId: other, reference: null, accessToken: null });
  assert.deepEqual(openAccess({ ticketId: other, key: KEY }, saved), { ticketId: other, reference: null, accessToken: KEY });
});

test("the key leaves the address, and an account opens its own conversation without a token", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.match(read("components/support/SupportChat.tsx"), /replaceState\(null, "", `\$\{pathname\}\$\{search\}`\)/);
  assert.match(read("lib/support.ts"), /accessToken \? \{ "x-support-ticket-token": accessToken \} : \{\}/);
});

test("failures read in plain words", () => {
  assert.match(supportTrouble(new Error("ticket not found"), true).text, /link in the email/);
  assert.equal(supportTrouble(new Error("ticket not found")).gone, true);
  assert.match(supportTrouble(new Error("too many messages; try again later")).text, /Wait an hour/);
  assert.match(supportTrouble(new TypeError("Failed to fetch")).text, /connection/);
});

test("each message says who wrote it", () => {
  assert.equal(authorLabel({ authorType: "assistant", authorName: "AGON guide" }), "Agon guide");
  assert.equal(authorLabel({ authorType: "staff", authorName: "Ada" }), "Ada, Agon team");
});

test("signed-out visitors can reach help on a phone, where the floating button is hidden", () => {
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.match(read("app/agents/page.tsx"), /href="\/support"/);
  assert.match(read("components/r2/SignInFlow.tsx"), /href="\/support"/);
});

test("a reply box starts empty, and a reference already in the conversation is not sent again", () => {
  const chat = readFileSync(new URL("../../components/support/SupportChat.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(chat, /useState\(reference/);
  assert.match(chat, /messages\.some\(\(m\) => m\.body\.includes\(reference\)\)/);
  assert.match(chat, /withReference\(draft, unsent\)/);
});
