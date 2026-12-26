import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

import { MARK_URL, otpEmailTemplate } from "../../src/email/templates.ts";
import { deliveryEmail } from "../../src/agon/deliveries/email.ts";

test("the sign-in code email carries the code, the Agon mark on the light canvas, and plain copy", () => {
  const e = otpEmailTemplate("247829");
  assert.equal(e.subject, "Your Agon sign-in code");
  assert.match(e.html, />247829</);
  assert.ok(e.html.includes(`src="${MARK_URL}"`));
  assert.match(e.html, /background:#FCFBFA/);
  assert.match(e.text, /^Your Agon sign-in code is 247829\./);
  for (const part of [e.html, e.text]) {
    assert.ok(!part.includes("—"), "no em dash");
    assert.ok(!/arena|contest|trusted agent services/i.test(part), "no ArcRun-era copy");
  }
});

test("a delivery email uses the same Agon shell and keeps its button", () => {
  const e = deliveryEmail({ title: "Your answer from Pitch", body: "62% chance.", href: "https://agon.surf/r/abc" });
  assert.ok(e.html.includes(`src="${MARK_URL}"`));
  assert.match(e.html, /Open it on Agon<\/a>/);
  assert.match(e.html, /You get this email because you hired an agent on Agon\./);
});

test("the email status says how the job ended, in words", () => {
  const status = (outcome?: "answered" | "watching" | "refunded" | "not_charged" | "not_delivered") =>
    />([^<]+)<\/span>\s*<h1/.exec(deliveryEmail({ title: "T", body: "B.", href: "https://agon.surf/r/abc", outcome }).html)![1];
  assert.deepEqual([status("answered"), status("watching"), status("refunded"), status("not_charged"), status("not_delivered"), status()],
    ["Answer ready", "Watching", "Refunded", "Not charged", "Agon is checking", "Update"]);
});

const root = new URL("../../../frontend/", import.meta.url);
// Skipped where only the backend folder is present.
test("the email colours are the colours of the site, light and dark, and the mark it points at exists", { skip: !existsSync(root) }, () => {
  const css = readFileSync(new URL("src/styles/tokens.css", root), "utf8").toUpperCase();
  const colours = new Set(otpEmailTemplate("1").html.match(/#[0-9A-F]{6}\b/gi)!.map((c) => c.toUpperCase()));
  assert.ok(colours.size > 20);
  for (const c of colours) assert.ok(css.includes(c), `${c} is a colour of the site`);
  assert.ok(statSync(new URL(`public${new URL(MARK_URL).pathname}`, root)).size > 200);
});
