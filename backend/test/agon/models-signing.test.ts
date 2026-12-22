import assert from "node:assert/strict";
import test from "node:test";
import type { Address } from "viem";

import { agonNetwork } from "../../src/agon/network.ts";
import { assertUptoDocument, PERMIT2, UPTO_PROXY, UptoRefusedError, type UptoTerms } from "../../src/agon/models/usage-payment.ts";
import type { TypedDataInput } from "../../src/agon/payments/signing-policy.ts";

const network = agonNetwork("arc-testnet");
const BUYER = "0x1111111111111111111111111111111111111111" as Address;
const SELLER = "0x2222222222222222222222222222222222222222" as Address;
const FACILITATOR = "0x2240278661b83f55D31B2506F77266f6fFd21D55" as Address;
const NOW = new Date("2026-12-22T12:00:00Z");
const SEC = Math.floor(NOW.getTime() / 1000);
const terms: UptoTerms = {
  scheme: "upto", network: network.caip2, amount: "5325", asset: network.usdc, payTo: SELLER, maxTimeoutSeconds: 300,
  extra: { name: "USDC", version: "2", assetTransferMethod: "permit2", facilitatorAddress: FACILITATOR },
};

const message = {
  permitted: { token: network.usdc, amount: "5325" }, spender: UPTO_PROXY, nonce: "7", deadline: String(SEC + 300),
  witness: { to: SELLER, facilitator: FACILITATOR, validAfter: String(SEC - 60) },
};
const maximum: TypedDataInput = { domain: { name: "Permit2", chainId: network.chainId, verifyingContract: PERMIT2 }, types: {}, primaryType: "PermitWitnessTransferFrom", message };
const permitMessage = { owner: BUYER, spender: PERMIT2, value: "5325", nonce: "0", deadline: String(SEC + 300) };
const permit: TypedDataInput = { domain: { name: "USDC", version: "2", chainId: network.chainId, verifyingContract: network.usdc }, types: {}, primaryType: "Permit", message: permitMessage };

const check = (typed: TypedDataInput) => assertUptoDocument(typed, { network, buyer: BUYER, terms, now: NOW });

test("signs the approved maximum", () => { assert.doesNotThrow(() => check(maximum)); });
test("signs the permit for the same maximum", () => { assert.doesNotThrow(() => check(permit)); });

const wrong: [string, TypedDataInput][] = [
  ["mainnet chain", { ...maximum, domain: { ...maximum.domain, chainId: 5042 } }],
  ["higher maximum", { ...maximum, message: { ...message, permitted: { ...message.permitted, amount: "5326" } } }],
  ["other token", { ...maximum, message: { ...message, permitted: { ...message.permitted, token: SELLER } } }],
  ["other spender", { ...maximum, message: { ...message, spender: SELLER } }],
  ["other recipient", { ...maximum, message: { ...message, witness: { ...message.witness, to: BUYER } } }],
  ["other facilitator", { ...maximum, message: { ...message, witness: { ...message.witness, facilitator: SELLER } } }],
  ["long deadline", { ...maximum, message: { ...message, deadline: String(SEC + 86_400) } }],
  ["unlimited permit", { ...permit, message: { ...permitMessage, value: String(2n ** 256n - 1n) } }],
  ["permit to a stranger", { ...permit, message: { ...permitMessage, spender: SELLER } }],
  ["unknown document", { ...maximum, primaryType: "TransferWithAuthorization" }],
  ["permit that lasts a day", { ...permit, message: { ...permitMessage, deadline: String(SEC + 86_400) } }],
  ["permit owned by another wallet", { ...permit, message: { ...permitMessage, owner: SELLER } }],
  ["permit on another token", { ...permit, domain: { ...permit.domain, verifyingContract: SELLER } }],
  ["maximum on a fake Permit2", { ...maximum, domain: { ...maximum.domain, verifyingContract: SELLER } }],
  ["fields missing", { ...maximum, message: {} }],
];
for (const [name, doc] of wrong) {
  test(`refuses: ${name}`, () => { assert.throws(() => check(doc), UptoRefusedError); });
}
