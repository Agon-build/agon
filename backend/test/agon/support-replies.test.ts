import assert from "node:assert/strict";
import test from "node:test";

import { bellNotice, messageEmail } from "../../src/agon/deliveries/messages.ts";
import { supportLinkKey, supportLinkValid } from "../../src/support/link.ts";

const TICKET = "0ae9c2fe-6cfb-428b-98bb-ee4baf76261f";
const OTHER = "1ae9c2fe-6cfb-428b-98bb-ee4baf76261f";
const SECRET = "test-secret";
const HREF = `https://agon.surf/support?ticket=${TICKET}`;
const reply = { title: "Agon support replied: AGN-ABCDEFGH", body: "Hello <b>Sam</b>.\n\nYour refund is on its way.", href: HREF, eventKey: `support:${TICKET}:${OTHER}` };

test("a link key opens its own conversation only, and only with the server's secret", () => {
  const key = supportLinkKey(SECRET, TICKET);
  assert.match(key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(supportLinkValid(SECRET, TICKET, key), true);
  assert.equal(supportLinkValid(SECRET, OTHER, key), false);
  assert.equal(supportLinkValid("another-secret", TICKET, key), false);
  for (const bad of ["", "x", `${key}x`, undefined]) assert.equal(supportLinkValid(SECRET, TICKET, bad), false);
});

test("the support email holds the whole reply and a link that opens the conversation", () => {
  const e = messageEmail(reply, SECRET);
  const link = `${HREF}#key=${supportLinkKey(SECRET, TICKET)}`;
  assert.equal(e.subject, reply.title);
  assert.ok(e.html.includes(`href="${link}"`));
  assert.ok(e.text.includes(link));
  assert.ok(e.html.includes("Hello &lt;b&gt;Sam&lt;/b&gt;.") && e.html.includes("Your refund is on its way."));
  assert.match(e.text, /You get this email because you wrote to Agon support\./);
  assert.ok(!/hired an agent|Rate this job/.test(e.html + e.text));
  assert.ok(!(e.html + e.text).includes("\u2014"), "no em dash");
});

test("a finished job still gets the delivery email", () => {
  const e = messageEmail({ title: "Your answer from Pitch", body: "Yes.", href: `https://agon.surf/r/${OTHER}`, eventKey: `job:${OTHER}:delivered` }, SECRET);
  assert.match(e.text, /Rate this job/);
});

test("the bell notice carries the outcome of a job, and support replies have their own kind", () => {
  const job = bellNotice({ title: "t", body: "b", href: "https://agon.surf/r/x", eventKey: "job:x:refunded", outcome: "refunded" });
  assert.deepEqual(job, { kind: "agon_delivery", title: "t", body: "b", href: "https://agon.surf/r/x", context: { outcome: "refunded" } });
  const support = bellNotice({ ...reply, outcome: null });
  assert.deepEqual([support.kind, support.href, support.context], ["agon_support", HREF, undefined]);
  assert.ok(!support.href.includes("key="), "the key is only ever in the email");
});
