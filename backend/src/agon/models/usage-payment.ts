/// Paying for one model reply with Circle's Facilitator Service, x402 `upto`:
/// the agent wallet signs a maximum and Agon settles only what the reply used.
/// Proven on Arc Testnet by scripts/usage-payment-check.ts (2026-12-22).

import { randomBytes } from "node:crypto";

import { UptoEvmScheme } from "@x402/evm/upto/client";
import { getAddress, isAddressEqual, parseAbi, type Address, type Hex } from "viem";

import type { AgonNetwork } from "../network.ts";
import type { TypedDataInput } from "../payments/signing-policy.ts";

export const PERMIT2: Address = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
export const UPTO_PROXY: Address = "0x4020A4f3b7b90ccA423B9fabCc0CE57C6C240002";
export const SIGNATURE_SECONDS = 300;

export type UptoTerms = {
  scheme: "upto";
  network: `eip155:${number}`;
  amount: string;
  asset: Address;
  payTo: Address;
  maxTimeoutSeconds: typeof SIGNATURE_SECONDS;
  extra: { name: string; version: string; assetTransferMethod: "permit2"; facilitatorAddress: Address };
};

/// What the wallet signed, exactly as it is sent to Circle. Kept until the
/// request ends, because a retry must send the same bytes.
export type SignedPayment = {
  x402Version: 2;
  resource: { url: string; description: string; mimeType: string };
  accepted: UptoTerms;
  payload: { signature: Hex; permit2Authorization: { nonce: string; deadline: string } & Record<string, unknown> };
  extensions: Record<string, unknown>;
};

export class UptoRefusedError extends Error {
  reason: string;
  constructor(reason: string) {
    super(`refused to sign: ${reason}`);
    this.name = "UptoRefusedError";
    this.reason = reason;
  }
}

/// The wallet signs two documents for a reply and nothing else: the Permit2
/// maximum, and the USDC permit for that same maximum. Every field that can
/// move money is compared with the stored terms.
export function assertUptoDocument(typed: TypedDataInput, i: { network: AgonNetwork; buyer: Address; terms: UptoTerms; now: Date }): void {
  const refuse = (why: string): never => { throw new UptoRefusedError(why); };
  const same = (a: unknown, b: Address) => { try { return isAddressEqual(a as Address, b); } catch { return false; } };
  const whole = (v: unknown): bigint => {
    if (typeof v === "bigint") return v;
    if (typeof v === "number" && Number.isSafeInteger(v)) return BigInt(v);
    if (typeof v === "string" && /^\d+$/.test(v)) return BigInt(v);
    return refuse("a number is missing");
  };
  const fields = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const { terms } = i;
  const m = fields(typed.message);
  const now = BigInt(Math.floor(i.now.getTime() / 1000));

  if (whole(typed.domain.chainId) !== BigInt(i.network.chainId)) refuse("wrong chain");
  const deadline = whole(m.deadline);
  if (deadline <= now) refuse("deadline has passed");
  if (deadline > now + BigInt(terms.maxTimeoutSeconds) + 5n) refuse("deadline too far away");

  if (typed.primaryType === "PermitWitnessTransferFrom") {
    const permitted = fields(m.permitted);
    const witness = fields(m.witness);
    if (!same(typed.domain.verifyingContract, PERMIT2)) refuse("not the Permit2 contract");
    if (!same(permitted.token, i.network.usdc)) refuse("not USDC");
    if (whole(permitted.amount) !== BigInt(terms.amount)) refuse("maximum differs from the terms");
    if (!same(m.spender, UPTO_PROXY)) refuse("unknown spender");
    if (!same(witness.to, terms.payTo)) refuse("wrong recipient");
    if (!same(witness.facilitator, terms.extra.facilitatorAddress)) refuse("wrong facilitator");
  } else if (typed.primaryType === "Permit") {
    if (!same(typed.domain.verifyingContract, i.network.usdc)) refuse("not the USDC contract");
    if (!same(m.owner, i.buyer)) refuse("wrong owner");
    if (!same(m.spender, PERMIT2)) refuse("permit is not for Permit2");
    if (whole(m.value) !== BigInt(terms.amount)) refuse("permit differs from the maximum");
  } else refuse(`unexpected document ${typed.primaryType}`);
}

export type SettleResult =
  | { state: "completed"; txHash: Hex | null; amount: bigint }
  | { state: "pending"; paymentId: string | null }
  | { state: "failed"; reason: string }
  /** No answer that can be trusted. Ask again; never treat it as paid or unpaid. */
  | { state: "unknown"; detail: string };

export interface UsagePayments {
  /** Read fresh for each request: Circle rotates the facilitator address. */
  terms(i: { payTo: Address; maximum: bigint }): Promise<UptoTerms>;
  sign(i: { walletId: string; address: Address; terms: UptoTerms }): Promise<{ payment: SignedPayment; nonce: bigint; deadline: Date }>;
  verify(p: SignedPayment): Promise<{ ok: true } | { ok: false; reason: string }>;
  /** Charges the amount used. Repeating it with the same payment cannot charge twice. */
  settle(p: SignedPayment, amount: bigint): Promise<SettleResult>;
  status(paymentId: string): Promise<SettleResult>;
  /** Whether Permit2 has spent this signature; null when the chain cannot be read. */
  signatureUsed(owner: Address, nonce: bigint): Promise<boolean | null>;
}

const FACILITATOR_URL = "https://api.circle.com/v1/facilitator/x402";
const RESOURCE = { url: "https://api.agon.surf/agon/models/requests", description: "One model reply on Agon", mimeType: "application/json" };
const NONCE_ABI = parseAbi(["function nonceBitmap(address, uint256) view returns (uint256)"]);
const DOMAIN_FIELDS = [["name", "string"], ["version", "string"], ["chainId", "uint256"], ["verifyingContract", "address"]] as const;
const HASH = /^0x[0-9a-fA-F]{64}$/;

type Reply = { status: number; body: Record<string, any> };

export function createUsagePayments(d: {
  network: AgonNetwork;
  apiKey: string;
  signJson: (walletId: string, json: string) => Promise<Hex>;
  readContract: (args: any) => Promise<unknown>;
  fetch?: typeof fetch;
  now: () => Date;
  wait?: (ms: number) => Promise<void>;
}): UsagePayments {
  const send = d.fetch ?? fetch;
  const wait = d.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  /// A 503 means Circle was busy and did nothing, so only that is sent again.
  async function circle(path: string, timeoutMs: number, body?: unknown): Promise<Reply> {
    const json = body === undefined ? undefined : JSON.stringify(body);
    for (let attempt = 0; ; attempt++) {
      const res = await send(`${FACILITATOR_URL}${path}`, {
        method: json ? "POST" : "GET",
        headers: { authorization: `Bearer ${d.apiKey}`, ...(json ? { "content-type": "application/json" } : {}) },
        ...(json ? { body: json } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      if (res.status === 503 && attempt < 3) { await wait((attempt + 1) * 1_000); continue; }
      let parsed: unknown = null;
      try { parsed = JSON.parse(text); } catch { /* read as no answer below */ }
      return { status: res.status, body: parsed && typeof parsed === "object" ? (parsed as Record<string, any>) : {} };
    }
  }
  const paid = (transaction: unknown, amount: unknown): SettleResult =>
    typeof transaction === "string" && HASH.test(transaction) && typeof amount === "string" && /^\d+$/.test(amount)
      ? { state: "completed", txHash: transaction.toLowerCase() as Hex, amount: BigInt(amount) }
      : { state: "unknown", detail: "completed without a transaction or an amount" };
  const name = (e: unknown) => (e instanceof Error ? e.name : "error");

  return {
    async terms({ payTo, maximum }) {
      const { status, body } = await circle("/supported", 10_000);
      const kinds: Record<string, any>[] = Array.isArray(body.kinds) ? body.kinds : [];
      const kind = kinds.find((k) => k.scheme === "upto" && k.network === d.network.caip2);
      if (!kind) throw new Error(`Circle does not list usage payments on ${d.network.label} (HTTP ${status})`);
      const facilitator = getAddress(kind.extra?.facilitatorAddress);
      const signers: string[] = body.signers?.[d.network.caip2] ?? [];
      if (!isAddressEqual(kind.asset, d.network.usdc)) throw new Error("Circle lists another asset than USDC");
      if (!signers.some((s) => isAddressEqual(s as Address, facilitator))) throw new Error("the facilitator is not in Circle's signer list");
      return {
        scheme: "upto", network: d.network.caip2, amount: maximum.toString(), asset: d.network.usdc, payTo: getAddress(payTo), maxTimeoutSeconds: SIGNATURE_SECONDS,
        extra: { name: String(kind.extra.name), version: String(kind.extra.version), assetTransferMethod: "permit2", facilitatorAddress: facilitator },
      };
    },

    async sign({ walletId, address, terms }) {
      if (terms.maxTimeoutSeconds !== SIGNATURE_SECONDS) throw new UptoRefusedError("deadline too far away");
      const signer = {
        address,
        readContract: d.readContract,
        signTypedData: async (typed: TypedDataInput) => {
          assertUptoDocument(typed, { network: d.network, buyer: address, terms, now: d.now() });
          const domainTypes = DOMAIN_FIELDS.filter(([field]) => typed.domain[field] !== undefined).map(([field, type]) => ({ name: field, type }));
          return d.signJson(walletId, JSON.stringify(
            { types: { EIP712Domain: domainTypes, ...typed.types }, domain: typed.domain, primaryType: typed.primaryType, message: typed.message },
            (_key, value) => (typeof value === "bigint" ? value.toString() : value),
          ));
        },
      };
      const signed = await new UptoEvmScheme(signer as never).createPaymentPayload(2, terms as never, { extensions: { eip2612GasSponsoring: {} } } as never);
      // Through JSON once, so what is stored, sent and sent again is the same.
      const payment = JSON.parse(JSON.stringify({
        x402Version: 2, resource: RESOURCE, accepted: terms, payload: signed.payload,
        extensions: { ...(signed as { extensions?: object }).extensions, "payment-identifier": { info: { required: true, id: `pay_${randomBytes(12).toString("hex")}` } } },
      })) as SignedPayment;
      const { nonce, deadline } = payment.payload.permit2Authorization;
      return { payment, nonce: BigInt(nonce), deadline: new Date(Number(deadline) * 1000) };
    },

    async verify(p) {
      try {
        const { status, body } = await circle("/verify", 20_000, { x402Version: 2, paymentPayload: p, paymentRequirements: p.accepted });
        return status === 200 && body.isValid === true ? { ok: true } : { ok: false, reason: String(body.invalidReason ?? `http_${status}`) };
      } catch (e) {
        return { ok: false, reason: name(e) };
      }
    },

    async settle(p, amount) {
      let reply: Reply;
      try {
        reply = await circle("/settle", 60_000, { x402Version: 2, paymentPayload: p, paymentRequirements: { ...p.accepted, amount: amount.toString() } });
      } catch (e) {
        return { state: "unknown", detail: name(e) };
      }
      const { status, body } = reply;
      if (status === 400 || status === 422) return { state: "failed", reason: `http_${status}` };
      if (status !== 200 || typeof body.success !== "boolean") return { state: "unknown", detail: `http_${status}` };
      if (body.success) {
        const result = paid(body.transaction, body.amount);
        return result.state === "completed" && result.amount !== amount ? { state: "unknown", detail: "settled another amount" } : result;
      }
      if (body.errorReason === "settlement_pending") return { state: "pending", paymentId: body.extensions?.["settlement-status"]?.paymentId ?? null };
      return { state: "failed", reason: String(body.errorReason ?? "refused") };
    },

    async status(paymentId) {
      try {
        const { status, body } = await circle(`/status/${encodeURIComponent(paymentId)}`, 20_000);
        if (status !== 200) return { state: "unknown", detail: `http_${status}` };
        if (body.status === "completed") return paid(body.transaction, body.amount);
        if (body.status === "failed") return { state: "failed", reason: String(body.reason ?? "failed") };
        return body.status === "pending" ? { state: "pending", paymentId } : { state: "unknown", detail: "no status" };
      } catch (e) {
        return { state: "unknown", detail: name(e) };
      }
    },

    async signatureUsed(owner, nonce) {
      try {
        const word = (await d.readContract({ address: PERMIT2, abi: NONCE_ABI, functionName: "nonceBitmap", args: [owner, nonce >> 8n] })) as bigint;
        return ((word >> (nonce & 255n)) & 1n) === 1n;
      } catch {
        return null;
      }
    },
  };
}
