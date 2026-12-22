/// /agon/models: the offer is public; quotes and requests belong to the person
/// signed in on the web. Access tokens are refused, because this is a finished
/// feature inside Agon and not a model API.

import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";

import { explorerTxUrl, type AgonNetwork } from "../network.ts";
import { formatUsdc } from "../payments/bargain.ts";
import { answerWarning } from "../safety/answer-scan.ts";
import { createRateLimiter } from "../stage/rate-limit.ts";
import { operatorOwnerRef } from "../stage/settings.ts";
import { MODEL_ID, offerFor, OFFERS, REPLY_LIMITS } from "./catalog.ts";
import { chargeFor, part } from "./price.ts";
import type { ModelService, ModelsSettings } from "./service.ts";
import type { ModelRequest } from "./store.ts";

const quoteBody = z.object({ model: z.string().max(100), text: z.string().max(50_000), replyLimit: z.number().int() });

export function requestView(r: ModelRequest, network: AgonNetwork) {
  const used = r.state === "charged" && r.charge !== null && r.inputTokens !== null && r.outputTokens !== null
    ? { inputTokens: r.inputTokens, outputTokens: r.outputTokens, charge: r.charge, ...sums(r, r.inputTokens, r.outputTokens) } : null;
  const offer = OFFERS.find((o) => o.model === r.model);
  return {
    id: r.id, state: r.state, reason: r.reason, model: r.model, name: offer?.name ?? r.model, provider: offer?.provider ?? null,
    replyLimit: r.replyLimit, maximum: formatUsdc(r.maximum), expiresAt: r.quoteExpiresAt.toISOString(),
    lines: { input: formatUsdc(part(r.inputBound, r.rates.inputPerM)), reply: formatUsdc(part(r.replyLimit, r.rates.outputPerM)), fee: formatUsdc(r.fee) },
    reply: r.reply, stoppedAtLimit: r.reply !== null && r.stopReason === "max_tokens",
    // Every reply is read as data before anyone sees it (safety/answer-scan.ts).
    warning: r.reply === null ? null : answerWarning(r.reply),
    receipt: used && {
      inputTokens: used.inputTokens, outputTokens: used.outputTokens, input: formatUsdc(used.input), reply: formatUsdc(used.reply), fee: formatUsdc(r.fee),
      coveredByAgon: formatUsdc(used.absorbed), charged: formatUsdc(used.charge), unused: formatUsdc(r.maximum - used.charge), txUrl: r.txHash ? explorerTxUrl(network, r.txHash) : null,
    },
    createdAt: r.createdAt.toISOString(),
  };
}
const sums = (r: ModelRequest, inputTokens: number, outputTokens: number) => {
  const { input, reply, absorbed } = chargeFor({ inputTokens, outputTokens, rates: r.rates, fee: r.fee, maximum: r.maximum });
  return { input, reply, absorbed };
};

export function createModelRoutes(d: {
  service: ModelService;
  settings: ModelsSettings;
  network: AgonNetwork;
  requireAuth: MiddlewareHandler<{ Variables: { address: string } }>;
  now: () => Date;
}): Hono<{ Variables: { address: string } }> {
  const app = new Hono<{ Variables: { address: string } }>();
  const owner = (c: { get(key: "address"): string }) => operatorOwnerRef(c.get("address"));
  const quoteLimit = createRateLimiter({ limit: 10, windowMs: 60_000 });

  app.get("/", (c) => {
    const offer = OFFERS.find((o) => o.model === MODEL_ID)!;
    const reason = !d.settings.accepting ? "off" : offerFor(MODEL_ID, d.now()).ok ? null : "rate_expired";
    return c.json({
      available: reason === null, reason, model: offer.model, name: offer.name, creator: offer.creator, provider: offer.provider, region: offer.region,
      retention: offer.retention, training: offer.training, inputPerM: formatUsdc(offer.rates.inputPerM), outputPerM: formatUsdc(offer.rates.outputPerM),
      fee: formatUsdc(d.settings.fee), rateVersion: offer.rateVersion, replyLimits: [...REPLY_LIMITS],
    });
  });

  const personal: MiddlewareHandler = async (c, next) => { await next(); c.header("cache-control", "no-store"); };
  for (const path of ["/quotes", "/requests", "/requests/*"]) app.use(path, personal, d.requireAuth);

  app.post("/quotes", async (c) => {
    const body = quoteBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "invalid_body" }, 400);
    if (!quoteLimit(owner(c))) return c.json({ error: "rate_limited" }, 429);
    const out = await d.service.quote(owner(c), body.data);
    return c.json(out.ok ? { ok: true, request: requestView(out.request, d.network) } : out);
  });

  app.post("/requests/:id/confirm", async (c) => {
    const out = await d.service.confirm(owner(c), c.req.param("id"));
    if (!out.ok) return out.code === "not_found" ? c.json({ error: "not_found" }, 404) : c.json(out);
    return c.json({ ok: true, request: requestView(out.request, d.network) });
  });

  app.get("/requests/:id", async (c) => {
    const r = await d.service.get(owner(c), c.req.param("id"));
    return r ? c.json({ request: requestView(r, d.network) }) : c.json({ error: "not_found" }, 404);
  });

  app.get("/requests", async (c) => c.json({ requests: (await d.service.list(owner(c))).map((r) => requestView(r, d.network)) }));
  return app;
}
