import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { approvalExpiry, approvalHome, sentence, signInErrorText } from "./sign-in-copy.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("each email code problem says what to do next", () => {
  const say = (m: string) => signInErrorText(new Error(m));
  assert.equal(say("wrong code"), "That code is not right. Check your latest email.");
  assert.equal(say("code expired; request a new one"), "That code expired. Send a new one.");
  assert.equal(say("too many tries; request a new code"), "Too many tries. Send a new code.");
  assert.equal(say("too many tries; wait a few minutes"), "Too many tries. Wait a few minutes.");
  assert.equal(say("please wait 42s before requesting a new code"), "Wait 42 seconds, then ask for a new code.");
  assert.equal(say("too many codes requested today; try again tomorrow"), "Too many codes today. Try tomorrow, or use a wallet.");
  assert.equal(say("valid email required"), "That does not look like an email address.");
});

test("a code failure never talks about a wallet signature", () => {
  assert.doesNotMatch(signInErrorText(new Error("could not verify the code")), /signature/);
});

test("server text and wallet dumps never reach the page", () => {
  assert.equal(signInErrorText(new Error("ECONNREFUSED 10.0.0.4:5432 at pool")), "Sign-in did not go through. Try again.");
  assert.equal(signInErrorText(new Error("User rejected the request. Request Arguments: from 0xabc")), "You cancelled the request.");
  const cancelled = new Error("The operation either timed out or was not allowed."); cancelled.name = "NotAllowedError";
  assert.equal(signInErrorText(cancelled), "Cancelled or timed out. Try again.");
});

test("shared error lines become sentences", () => {
  assert.equal(sentence("wrong network. switch to arc and try again."), "Wrong network. Switch to Arc and try again.");
});

test("an approval says when it ends, that nothing moved, and where to go after", () => {
  assert.equal(approvalExpiry("over_limit_hire", "2026-12-22T10:45:00.000Z"), "Expires at 10:45 UTC. No payment yet.");
  assert.equal(approvalExpiry("unfreeze", "nonsense"), "Still frozen.");
  assert.equal(approvalHome("withdraw").href, "/account#wallet");
  assert.equal(approvalHome("unfreeze").href, "/account#limits");
  assert.equal(approvalHome(null).href, "/work");
});

test("a verified code opens the session with the token from that code", () => {
  const flow = read("components/r2/SignInFlow.tsx");
  assert.match(flow, /const verificationToken = await verifyEmailOtp\(/);
  assert.match(flow, /await sessionFromEmail\([^,]+, verificationToken\)/);
  assert.match(flow, /instanceof EmailOtpUnavailableError/);
});

test("sign-in, approval and access pages use the R2 look", () => {
  for (const p of ["app/login/page.tsx", "components/pengu/LoginModal.tsx", "app/approve/ApproveClient.tsx", "app/connect/ConnectClient.tsx", "app/cli/authorize/CliAuthorizeClient.tsx"]) {
    assert.doesNotMatch(read(p), /font-stencil|TagButton|BracketedCell|font-display/, p);
  }
});
