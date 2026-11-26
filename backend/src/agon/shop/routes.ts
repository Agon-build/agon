/// /agon/shop: the business shelf. The shelf is public; everything else needs
/// a signed-in account. Answers carry words for the buyer (`message`) next to
/// the machine code (`error`), so pages never show a raw code.

import { Hono, type MiddlewareHandler } from "hono";

import { clientAddress } from "../../http/client-address.ts";
import { operatorOwnerRef } from "../stage/settings.ts";
import { shelf, type ShelfService } from "./catalog.ts";
import { COUNTRIES, countryOf, type CountryCode } from "./countries.ts";
import { HELD_LINE, refusalText, TEST_MONEY_BANNER, type NoticeKind } from "./copy.ts";
import { baseUnitsToUsdCents, localAmount, type ShownAmount } from "./money.ts";
import type { CopyNotice } from "./notify.ts";
import type { RateKeeper } from "./rates.ts";
import { RATE_ATTRIBUTION } from "./rates.ts";
import type { ShopService } from "./service.ts";
import type { ShopOrder, ShopStore } from "./store.ts";
import type { GrantAsk, GrantResult } from "./grants.ts";

type Vars = { Variables: { address: string } };

export type ShopRoutesDeps = {
  shop: ShopService;
  store: ShopStore;
  env: NodeJS.ProcessEnv;
  rates: RateKeeper;
  notify: CopyNotice;
  grants: { first(a: GrantAsk): Promise<GrantResult>; daily(a: GrantAsk): Promise<GrantResult> };
  /// The person's budget wallet (created on first use).
  ensureWallet(ownerRef: string): Promise<{ walletId: string; address: `0x${string}` }>;
  balanceOf(address: `0x${string}`): Promise<bigint | null>;
  /// The confirmed sign-in email of an account, if it has one.
  emailOf(operator: string): Promise<string | null>;
  requireAuth: MiddlewareHandler<Vars>;
  now: () => Date;
};

const refuse = (code: string, status: 400 | 403 | 404 | 409 | 429 | 503 = 400) => ({ body: { error: code, message: refusalText(code) }, status });

function shown(s: ShownAmount) {
  return s.kind === "local" ? { amount: s.amount, currency: s.currency, rateLine: s.rateLine } : { amount: s.amount, currency: "USD", note: s.note };
}

export function orderView(o: ShopOrder) {
  return {
    id: o.id, service: o.service, pay: o.pay, state: o.state, brief: o.brief,
    price: o.localAmount !== null && o.currency ? { amount: o.localAmount, currency: o.currency, usdCents: o.priceUsdCents } : { amount: o.priceUsdCents / 100, currency: "USD", usdCents: o.priceUsdCents },
    revisions: o.revisions, changeNote: o.changeNote,
    heldLine: ["held", "working", "checking", "delivered", "change_asked"].includes(o.state) ? HELD_LINE : null,
    acceptDeadline: o.acceptDeadline?.toISOString() ?? null, reviewDeadline: o.reviewDeadline?.toISOString() ?? null,
    refundDueAt: o.refundDueAt?.toISOString() ?? null, delivered: o.deliverableHash !== null,
    createdAt: o.createdAt.toISOString(), updatedAt: o.updatedAt.toISOString(),
  };
}

export function createShopRoutes(deps: ShopRoutesDeps) {
  const app = new Hono<Vars>();
  const owner = (c: { get(key: "address"): string }) => operatorOwnerRef(c.get("address"));

  async function card(s: ShelfService, code: CountryCode | null) {
    const country = code ? countryOf(code) : null;
    const rate = country ? await deps.rates.rateFor(country.currency) : null;
    const now = deps.now();
    return {
      key: s.key, title: s.title, youGet: s.youGet, pay: s.pay, deliveryTime: s.deliveryTime, orderable: s.orderable,
      price: s.priceUsdCents === null ? null : shown(localAmount(s.priceUsdCents, rate, now)),
      samplePrice: s.samplePriceUsdCents === null ? null : shown(localAmount(s.samplePriceUsdCents, rate, now)),
    };
  }

  app.get("/shelf", async (c) => {
    const code = countryOf(c.req.query("country") ?? "")?.code ?? null;
    return c.json({ countries: COUNTRIES, services: await Promise.all(shelf(deps.env).map((s) => card(s, code))), banner: TEST_MONEY_BANNER, rates: RATE_ATTRIBUTION });
  });

  for (const path of ["/me", "/start", "/country", "/test-money", "/orders", "/orders/*"]) app.use(path, deps.requireAuth);

  async function balanceView(ownerRef: string) {
    const account = await deps.store.getAccount(ownerRef);
    if (!account) return null;
    const raw = await deps.balanceOf(account.walletAddress).catch(() => null);
    const country = account.country ? countryOf(account.country) : null;
    const rate = country ? await deps.rates.rateFor(country.currency) : null;
    return {
      country: account.country,
      balance: raw === null ? null : shown(localAmount(baseUnitsToUsdCents(raw), rate, deps.now())),
      banner: TEST_MONEY_BANNER,
    };
  }

  app.get("/me", async (c) => {
    const view = await balanceView(owner(c));
    return view ? c.json({ account: true, ...view }) : c.json({ account: false, country: null, balance: null, banner: TEST_MONEY_BANNER });
  });

  /// First visit: pick a country. Makes the account, and sends the starting
  /// test money when the sign-in email is confirmed.
  app.post("/start", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { country?: unknown };
    const country = typeof body.country === "string" ? countryOf(body.country) : null;
    if (!country) { const r = refuse("bad_country"); return c.json(r.body, r.status); }
    const ownerRef = owner(c);
    const email = await deps.emailOf(c.get("address").toLowerCase());
    const wallet = await deps.ensureWallet(ownerRef);
    await deps.store.upsertAccount({ ownerRef, email: email ?? "", walletId: wallet.walletId, walletAddress: wallet.address, country: country.code });
    await deps.store.setCountry(ownerRef, country.code);
    let grant: { sent: boolean; message: string | null } = { sent: false, message: refusalText("no_email") };
    if (email) {
      const r = await deps.grants.first({ ownerRef, email, walletAddress: wallet.address, ip: clientAddress((n) => c.req.header(n)) });
      grant = r.kind === "sent" ? { sent: true, message: null } : { sent: false, message: refusalText(r.reason) };
    }
    return c.json({ ...(await balanceView(ownerRef)), grant });
  });

  app.post("/country", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { code?: unknown };
    const country = typeof body.code === "string" ? countryOf(body.code) : null;
    if (!country) { const r = refuse("bad_country"); return c.json(r.body, r.status); }
    if (!(await deps.store.setCountry(owner(c), country.code))) { const r = refuse("no_account", 409); return c.json(r.body, r.status); }
    return c.json(await balanceView(owner(c)));
  });

  app.post("/test-money", async (c) => {
    const ownerRef = owner(c);
    const account = await deps.store.getAccount(ownerRef);
    if (!account) { const r = refuse("no_account", 409); return c.json(r.body, r.status); }
    const r = await deps.grants.daily({ ownerRef, email: account.email, walletAddress: account.walletAddress, ip: clientAddress((n) => c.req.header(n)) });
    if (r.kind === "refused") return c.json({ error: r.reason, message: refusalText(r.reason), nextAt: r.nextAt?.toISOString() ?? null }, 429);
    return c.json({ sent: true, ...(await balanceView(ownerRef)) });
  });

  type Result = ShopOrder | { refused: string };
  type Out = { body: unknown; status: 200 | 400 | 404 | 409 };
  async function out(r: Result, kind: NoticeKind | null): Promise<Out> {
    if ("refused" in r) {
      const status = r.refused === "not_found" ? 404 : r.refused === "busy" ? 409 : 400;
      return { body: { error: r.refused, message: refusalText(r.refused) }, status };
    }
    if (kind) await deps.notify(r, kind).catch(() => {});
    return { body: { order: orderView(r) }, status: 200 };
  }
  const bad: Out = { body: { error: "bad_request", message: refusalText("bad_request") }, status: 400 };

  app.post("/orders", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { service?: unknown; brief?: unknown };
    if (typeof body.service !== "string" || !body.brief || typeof body.brief !== "object" || Array.isArray(body.brief) || JSON.stringify(body.brief).length > 20_000) return c.json(bad.body, bad.status);
    const r = await deps.shop.orderSample(owner(c), body.service, body.brief as Record<string, unknown>);
    const kind: NoticeKind | null = "refused" in r ? null : r.state === "sample_ready" ? "sample_ready" : r.state === "delivered" ? "delivered" : "received";
    const o = await out(r, kind);
    return c.json(o.body, o.status);
  });

  app.get("/orders", async (c) => c.json({ orders: (await deps.shop.list(owner(c), 50)).map(orderView) }));
  app.get("/orders/:id", async (c) => { const o = await out(await deps.shop.get(owner(c), c.req.param("id")), null); return c.json(o.body, o.status); });

  app.post("/orders/:id/hold", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { choice?: unknown };
    const choice = typeof body.choice === "string" ? body.choice.slice(0, 200) : "";
    const r = await deps.shop.hold(owner(c), c.req.param("id"), choice);
    const o = await out(r, "refused" in r ? null : r.state === "held" ? "started" : r.state === "not_paid" ? "not_paid" : null);
    return c.json(o.body, o.status);
  });
  app.post("/orders/:id/accept", async (c) => { const o = await out(await deps.shop.accept(owner(c), c.req.param("id")), "accepted"); return c.json(o.body, o.status); });
  app.post("/orders/:id/change", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { note?: unknown };
    const o = await out(await deps.shop.askChange(owner(c), c.req.param("id"), typeof body.note === "string" ? body.note : ""), null);
    return c.json(o.body, o.status);
  });
  app.post("/orders/:id/reject", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { reason?: unknown };
    const o = await out(await deps.shop.reject(owner(c), c.req.param("id"), typeof body.reason === "string" ? body.reason : ""), "rejected");
    return c.json(o.body, o.status);
  });

  return app;
}
