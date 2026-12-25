import { createHash } from "node:crypto";

import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Address, Hex } from "viem";
import { z } from "zod";

import type { AgonNetwork } from "../../network.ts";
import { exactPayment, type ExactSettler, type X402Paid } from "../../payments/exact-seller.ts";
import { LISTING_BODY_LIMIT_BYTES, answerListingCheck, createCertificationGate, type CertifyModelCaller } from "../../payments/listing-protocols.ts";
import type { PaymentsStore } from "../../payments/types.ts";
import { QUOTE_REFUSAL_MESSAGES, compareQuotes, type QuoteReading, type QuoteRefusal, type ReadQuotes } from "./quotes.ts";

/// Business agents Agon runs and sells per call over x402, for everyday work. The first is
/// Quote compare. Every check runs before payment is asked for, so a request that cannot be
/// answered is refused with nothing charged, and the paid answer is worked out from the same
/// reading of the offers the check used.

export const BUSINESS_KEYS = ["quotes"] as const;
export type BusinessKey = (typeof BUSINESS_KEYS)[number];
export const BUSINESS_AGENTS: Record<BusinessKey, { name: string; price: bigint; description: string }> = {
  quotes: { name: "Quote compare", price: 50_000n, description: "Quote compare: which offer costs less in total, with the arithmetic shown" },
};
/// The model only reads offers into numbers; the arithmetic is Agon's own.
export const BUSINESS_MODEL = "global.anthropic.claude-haiku-5-5";
export type BusinessSeller = { payTo: Address; settle: ExactSettler };

const quotesBody = z.object({
  offers: z.string().trim().min(20).max(4000),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/).optional(),
  // A listing publishes every input as text, so a buyer's "1,000" means the number.
  quantity: z.preprocess(
    (v) => (typeof v === "string" && /^(\d+|\d{1,3}(,\d{3})+)$/.test(v.trim()) ? Number(v.replace(/,/g, "")) : v),
    z.number().int().positive().max(1_000_000_000).optional(),
  ),
}).strict();
const HOW_TO_ASK = "Send {\"offers\": \"<two or more offers, as written>\", \"currency\": \"NGN\" (optional), \"quantity\": 100 (optional)}.";

const READ_KEEP_MS = 10 * 60_000;
const READ_KEEP_MAX = 500;

const handle = z.object({ walletId: z.string().min(1), address: z.string().regex(/^0x[0-9a-fA-F]{40}$/) });
/// The business agents' seller wallets from AGON_BUSINESS_WALLETS, a JSON map of agent key to
/// wallet handle. A wrong value sells nothing and says why; it never stops payments.
export function businessWalletsFrom(env: Record<string, string | undefined>): { wallets: Partial<Record<BusinessKey, { walletId: string; address: Address }>>; problem: string | null } {
  const raw = env.AGON_BUSINESS_WALLETS?.trim();
  if (!raw) return { wallets: {}, problem: null };
  try {
    const parsed = z.record(handle).parse(JSON.parse(raw));
    const wallets: Partial<Record<BusinessKey, { walletId: string; address: Address }>> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!(BUSINESS_KEYS as readonly string[]).includes(key)) throw new Error(key);
      wallets[key as BusinessKey] = { walletId: value.walletId, address: value.address.toLowerCase() as Address };
    }
    return { wallets, problem: null };
  } catch {
    return { wallets: {}, problem: "AGON_BUSINESS_WALLETS must map quotes to a wallet handle" };
  }
}

export function createBusinessRoutes(deps: {
  network: AgonNetwork;
  sellers: Partial<Record<BusinessKey, BusinessSeller>>;
  store: Pick<PaymentsStore, "claimSellerNonce">;
  readQuotes: ReadQuotes;
  /** Answers a certification task sent to the agent. */
  callModel: CertifyModelCaller;
  now?: () => Date;
}): Hono {
  const app = new Hono<{ Variables: { x402: X402Paid } }>();
  const now = deps.now ?? (() => new Date());
  const answers = new WeakMap<Request, Record<string, unknown>>();
  const sellerFor = (key: string) => ((BUSINESS_KEYS as readonly string[]).includes(key) && deps.sellers[key as BusinessKey] ? { key: key as BusinessKey, seller: deps.sellers[key as BusinessKey]! } : null);
  const gates = new Map<string, ReturnType<typeof createCertificationGate>>();
  const gateFor = (key: string) => gates.get(key) ?? gates.set(key, createCertificationGate()).get(key)!;

  // One reading per request text, kept a few minutes: the unpaid check and the paid answer
  // use the same reading, so what the buyer was told can be answered is what they buy.
  const readings = new Map<string, { at: number; reading: QuoteReading | null }>();
  const readOnce = async (offers: string): Promise<QuoteReading | null> => {
    const key = createHash("sha256").update(offers).digest("hex");
    const t = now().getTime();
    const kept = readings.get(key);
    if (kept && t - kept.at < READ_KEEP_MS) return kept.reading;
    const reading = await deps.readQuotes(offers).catch(() => null);
    // A failed read is not kept, so trying again reads again.
    if (reading) {
      if (readings.size >= READ_KEEP_MAX) for (const [k, v] of readings) if (t - v.at >= READ_KEEP_MS || readings.size >= READ_KEEP_MAX) readings.delete(k);
      readings.set(key, { at: t, reading });
    }
    return reading;
  };

  /// The answer to a request, or why this agent does not sell one.
  const solve = async (raw: unknown): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; code: QuoteRefusal | "invalid_request" | "source_unavailable" }> => {
    const parsed = quotesBody.safeParse(raw);
    if (!parsed.success) return { ok: false, code: "invalid_request" };
    const reading = await readOnce(parsed.data.offers);
    if (!reading) return { ok: false, code: "source_unavailable" };
    const compared = compareQuotes(reading, { currency: parsed.data.currency, quantity: parsed.data.quantity });
    if (!compared.ok) return compared;
    return { ok: true, body: { agent: BUSINESS_AGENTS.quotes.name, ...compared.value, answeredAt: now().toISOString() } };
  };

  // Agon's quote test runs the same reading and arithmetic a buyer pays for.
  const quoteTotals = async (input: unknown) => {
    const answer = await solve(input);
    return answer.ok ? answer.body : null;
  };

  const refusal = (code: string) => {
    if (code === "invalid_request") return { status: 400 as const, json: { error: code, message: HOW_TO_ASK } };
    if (code === "source_unavailable") return { status: 503 as const, json: { error: code, message: "The offers could not be read just now. Try again in a minute. Nothing was charged." } };
    return { status: 422 as const, json: { error: code, message: QUOTE_REFUSAL_MESSAGES[code as QuoteRefusal] ?? "These offers cannot be compared." } };
  };

  app.use("/:key", bodyLimit({ maxSize: LISTING_BODY_LIMIT_BYTES, onError: (c) => c.json({ error: "body_too_large" }, 413) }));
  app.use("/:key", async (c, next) => {
    const found = sellerFor(c.req.param("key"));
    if (!found) return c.json({ error: "not_for_sale" }, 404);
    const raw = await c.req.raw.clone().json().catch(() => null);
    const check = await answerListingCheck(c, raw, { agent: { name: BUSINESS_AGENTS[found.key].name, capabilities: ["business", "analysis"] }, model: BUSINESS_MODEL, callModel: deps.callModel, gate: gateFor(found.key), quoteTotals });
    if (check === "preflight") return next();
    if (check) return check;
    if (!quotesBody.safeParse(raw).success) return c.json({ error: "invalid_request", message: HOW_TO_ASK }, 400);
    // The offers are read and compared before payment is asked for, so a buyer never signs for a refusal.
    if (!c.req.header("payment-signature") && !c.req.header("x-payment")) {
      const tried = await solve(raw);
      if (!tried.ok) {
        const r = refusal(tried.code);
        return c.json(r.json, r.status);
      }
    }
    return next();
  });

  app.post(
    "/:key",
    async (c, next) => {
      const { key, seller } = sellerFor(c.req.param("key"))!;
      return exactPayment({
        network: deps.network,
        payTo: seller.payTo,
        price: async () => BUSINESS_AGENTS[key].price,
        settle: seller.settle,
        claimNonce: (n, payer, nonce: Hex) => deps.store.claimSellerNonce(n, payer, nonce),
        description: BUSINESS_AGENTS[key].description,
        // The answer is made before the payment settles: a refusal leaves the buyer's money where it was.
        prepare: async (_payment, ctx) => {
          const answer = await solve(await ctx.req.raw.clone().json().catch(() => null));
          if (!answer.ok) return answer.code;
          answers.set(ctx.req.raw, answer.body);
          return null;
        },
        now,
      })(c, next);
    },
    (c) => c.json(answers.get(c.req.raw)!),
  );
  return app as unknown as Hono;
}
