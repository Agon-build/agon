import type { UseScreen } from "../safety/use-policy.ts";
import { assertPublicHttpsDestination } from "../manifest-inspector.ts";
import type { Visibility } from "../visibility.ts";
import type { CatalogEntry, RouteSource } from "./catalog.ts";
import type { Address } from "viem";

import { approvalHash } from "../payments/limits.ts";
import type { HireService } from "../payments/runtime.ts";
import type { PaymentsStore } from "../payments/types.ts";
import type { ModelCaller } from "../playground/seasons/house-agents.ts";
import { parseUsdc } from "../stage/money.ts";
import type { AskResult } from "../stage/services.ts";
import { createAgonSource, type AgonListingLite } from "./agon-source.ts";
import { createLiveness } from "./alive.ts";
import { createDeliveryRecords } from "./delivery-record.ts";
import type { Proof } from "./catalog.ts";
import { createCircleSource } from "./circle-source.ts";
import { fillInput } from "./fill-input.ts";
import { judgeFit } from "./fit.ts";
import { createEventReader, createMarketFinder } from "./live-market.ts";
import { readIntent } from "./intent.ts";
import { createRouter, type Router } from "./router.ts";

export type ListingView = {
  id?: unknown; agentId?: unknown; category?: unknown; status?: unknown; verification?: { status?: unknown };
  manifest?: { body?: unknown };
};
type ManifestBody = {
  service?: { name?: unknown; description?: unknown };
  invocation?: { endpoint?: unknown; requestSchema?: { properties?: unknown; required?: unknown }; timeoutMs?: unknown };
  pricing?: { amountUSDC?: unknown };
};

/// An indexed Agon listing, with its hosted service record, as a route entry.
export function listingLiteFrom(view: ListingView): AgonListingLite | null {
  const body = view.manifest?.body as ManifestBody | null | undefined;
  if (!body || typeof view.id !== "string" || typeof view.agentId !== "string" || typeof view.category !== "string") return null;
  const name = body.service?.name;
  const endpoint = body.invocation?.endpoint;
  const price = typeof body.pricing?.amountUSDC === "string" ? parseUsdc(body.pricing.amountUSDC) : null;
  if (typeof name !== "string" || typeof endpoint !== "string" || price === null) return null;
  return {
    reference: view.id, agentId: view.agentId, name, description: typeof body.service?.description === "string" ? body.service.description : "",
    category: view.category, endpoint, priceAtomic: price, latencyMs: typeof body.invocation?.timeoutMs === "number" ? body.invocation.timeoutMs : null,
    status: typeof view.status === "string" ? view.status : "Unknown", verified: view.verification?.status === "Verified", suspended: view.verification?.status === "Suspended", inputSchema: namedInputs(body.invocation?.requestSchema),
  };
}

/// The listing's named input fields, or null when it names none. Listings made
/// before named inputs publish only made-up required names, which Agon cannot fill.
function namedInputs(schema: { properties?: unknown; required?: unknown } | undefined): AgonListingLite["inputSchema"] {
  const props = schema?.properties;
  if (!props || typeof props !== "object" || Array.isArray(props) || Object.keys(props).length === 0) return null;
  const properties = props as Record<string, Record<string, unknown>>;
  const required = Array.isArray(schema!.required) ? schema!.required.filter((x): x is string => typeof x === "string" && x in properties) : [];
  return { type: "object", properties, required };
}

/// Builds the aggregator from the live services: Agon's indexed listings with
/// their Agon scores, Circle's catalog refreshed hourly, and one payments
/// runtime per network.
export function startRouting(deps: {
  listListingViews: () => Promise<ListingView[]>;
  proofFor: (agentId: string) => Promise<Proof | null>;
  testnet: HireService;
  testnetBalanceOf: (address: Address) => Promise<bigint | null>;
  testnetFeeAddress: Address | null;
  outside: { hire: HireService; balanceOf(address: Address): Promise<bigint | null>; feeAddress: Address | null } | null;
  feeBps: number;
  feeMin?: bigint;
  callModel: ModelCaller;
  model: string;
  store: Pick<PaymentsStore, "latestConfirmation" | "getJob" | "getBudgetWallet">;
  /** Paid hires of outside services, for the delivery record; unset keeps no record. */
  outsideOutcomes?: PaymentsStore["listOutsideOutcomes"];
  approvalUrl: (token: string) => string;
  newWalletAllowed?: () => boolean;
  leadAsk: (ownerRef: string, question: string) => Promise<AskResult>;
  startLoops?: boolean;
  /** What is hidden (AGON_HIDE_POLYMARKET); unset hides nothing. */
  visibility?: Visibility;
  /** The check for requests Agon does not take (safety/use-policy.ts); unset checks nothing. */
  screen?: UseScreen;
}): Router {
  const visibility = deps.visibility;
  let cache: { at: number; rows: AgonListingLite[] } | null = null;
  const agon = createAgonSource({
    listListings: async () => {
      if (cache && Date.now() - cache.at < 60_000) return cache.rows;
      const rows = (await deps.listListingViews()).map(listingLiteFrom).filter((r): r is AgonListingLite => r !== null && !visibility?.hidesEndpoint(r.endpoint));
      cache = { at: Date.now(), rows };
      return rows;
    },
    proofFor: deps.proofFor,
  });
  const circle = withoutHiddenOutside(createCircleSource(), visibility);
  const findLiveMarket = createMarketFinder();
  const safeDestination = (url: string) => assertPublicHttpsDestination(url).then(() => true, () => false);
  if (deps.startLoops !== false) {
    void circle.refresh();
    setInterval(() => { void circle.refresh(); }, 60 * 60_000).unref();
  }
  return createRouter({
    sources: [agon, circle],
    runtimes: { "arc-testnet": deps.testnet, ...(deps.outside ? { arc: deps.outside.hire } : {}) },
    readIntent: (text) => readIntent(text, deps.callModel, deps.model),
    judge: (text, list) => judgeFit(text, list, deps.callModel, deps.model),
    fill: (entry, text, intent) => fillInput(entry, text, intent, deps.callModel, deps.model),
    // While Polymarket is hidden, no request is matched to a Polymarket market.
    ...(visibility?.polymarketHidden ? {} : { findMarket: (text: string) => findLiveMarket(text, new Date()), readEvent: createEventReader() }),
    hiddenCategories: visibility?.hiddenCategories,
    screen: deps.screen,
    feeBps: deps.feeBps,
    feeMin: deps.feeMin,
    feeAddress: { "arc-testnet": deps.testnetFeeAddress, arc: deps.outside?.feeAddress ?? null },
    leadAsk: deps.leadAsk,
    store: deps.store,
    balanceOf: (network, address) => (network === "arc" ? (deps.outside?.balanceOf(address) ?? Promise.resolve(null)) : deps.testnetBalanceOf(address)),
    approvalUrl: deps.approvalUrl,
    newWalletAllowed: deps.newWalletAllowed,
    directEntry: (reference) => agon.entryFor(reference),
    leadEntry: () => agon.leadEntry(),
    safeDestination,
    alive: createLiveness({ safe: safeDestination }),
    // Outside services are paid on Arc mainnet, so that is where their record is read.
    ...(deps.outsideOutcomes ? { deliveries: createDeliveryRecords({ load: (since) => deps.outsideOutcomes!("arc", since) }) } : {}),
  });
}

/// One hire service for approval links that finishes each link on the runtime
/// of the network it was made for (withdraw and unfreeze record their network;
/// an over-limit hire is found through its job). The link is only read here,
/// so it is still unused when the right runtime redeems it.
export function approvalsByNetwork(testnet: HireService, outside: HireService | null, store: Pick<PaymentsStore, "getApproval" | "getJob">): HireService {
  const pick = async (token: string): Promise<HireService | null> => {
    const approval = /^[A-Za-z0-9_-]{20,128}$/.test(token) ? await store.getApproval(approvalHash(token)) : null;
    let network = typeof approval?.payload.network === "string" ? approval.payload.network : null;
    if (!network && approval && typeof approval.payload.jobId === "string") network = (await store.getJob(approval.payload.jobId))?.network ?? null;
    return network === "arc" ? outside : testnet;
  };
  return {
    ...testnet,
    completeApprovedHire: async (i) => (await pick(i.token))?.completeApprovedHire(i) ?? { ok: false, code: "outside_off" },
    wallets: {
      ...testnet.wallets,
      completeUnfreeze: async (token) => (await pick(token))?.wallets.completeUnfreeze(token) ?? { ok: false, code: "outside_off" },
      completeWithdraw: async (token) => (await pick(token))?.wallets.completeWithdraw(token) ?? { ok: false, code: "outside_off" },
    },
  };
}

/// The outside catalog without the services Agon hides; the refresh and status pass through.
export function withoutHiddenOutside<S extends RouteSource>(source: S, visibility: Visibility | undefined): S {
  if (!visibility?.polymarketHidden) return source;
  const keep = (list: CatalogEntry[]) => list.filter((e) => !visibility.hidesOutside(e));
  const wrapped = Object.create(source) as S;
  wrapped.search = (q) => source.search(q).then(keep);
  if (source.all) wrapped.all = () => source.all!().then(keep);
  return wrapped;
}
