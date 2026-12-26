import type { AgonNetworkId } from "../network.ts";
import { formatUsdc } from "../payments/bargain.ts";
import { ANSWER_WARNING, scanAnswer } from "../safety/answer-scan.ts";
import { inUsDollars, type MessageMoney } from "../stage/message-money.ts";
import { moneyName } from "../stage/money.ts";
/// What a person is told when their hire finishes: a title and one short paragraph in plain words,
/// written by code from the stored result (no model), and the page to open.

/// How a paid job ended. "not_delivered" was paid with no answer and no refund yet.
export type DeliveryOutcome = "answered" | "watching" | "refunded" | "not_charged" | "not_delivered";
export type DeliveryMessage = { title: string; body: string; href: string; outcome?: DeliveryOutcome | null };
export type DeliverableJob = {
  jobId: string;
  depth: number;
  providerLabel: string;
  priceAtomic: bigint;
  network: AgonNetworkId;
  state: string;
  /** Whether the payment settled; null or unset when that is not known yet. */
  charged?: boolean | null;
  request: unknown;
  result: unknown;
};

const REASONS: Readonly<Record<string, string>> = {
  no_market: "Polymarket has no open market that matches this question.",
  market_started: "The market for this already started, so it can no longer be forecast.",
  no_forecaster: "No forecaster could deliver within the budget.",
  lead_error: "Something went wrong while the agents worked.",
  market_closed: "That market has already closed, so there was nothing left to do on it.",
  market_not_found: "That market was not found on Polymarket.",
  not_yes_no: "That agent only takes Yes or No markets.",
  not_a_football_market: "This agent only works on football markets.",
  market_unavailable: "Polymarket did not answer at the time.",
  which_market: "That link held several markets and none was named.",
  invalid_size: "The size was not an amount in dollars.",
  unknown_side: "The side named is not one of that market's two outcomes.",
  unsupported_question: "That agent cannot answer that question.",
  not_enough_offers: "Fewer than two offers were sent to compare.",
  unreadable_offers: "The prices in the offers could not be read.",
  needs_currency: "The currency of the prices was not given.",
  mixed_currencies: "The offers were in different currencies.",
  needs_quantity: "The quantity being bought was not given.",
  price_too_precise: "A price had more than four decimal places.",
  payment_expired_unused: "The payment was never collected.",
};

const pct = (bps: number) => `${Math.round(bps / 100)}%`;
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const sentence = (s: string) => (s && !/[.?!]$/.test(s) ? `${s}.` : s);

function question(result: Record<string, unknown>): string {
  return str(rec(result.market).question);
}

/// The answer in one or two sentences, or null when Agon cannot read this agent's answer.
function answerText(name: string, r: Record<string, unknown>): string | null {
  const q = question(r);
  const lead = q ? `${q} ` : "";
  const chance = typeof r.probabilityBps === "number" ? r.probabilityBps : null;
  const market = typeof r.crowdBps === "number" ? r.crowdBps : typeof r.marketPriceBps === "number" ? r.marketPriceBps : null;
  if (chance !== null) {
    const reason = Array.isArray(r.reasons) ? str(r.reasons[0]) : "";
    return `${lead}${name} gives Yes a ${pct(chance)} chance${market !== null ? `; the market says ${pct(market)}` : ""}. ${sentence(reason)}`.trim();
  }
  if (typeof r.risk === "string" && Array.isArray(r.traps)) {
    const risk = { low: "Low dispute risk.", medium: "Some dispute risk.", high: "High dispute risk." }[r.risk] ?? "";
    return `${lead}${risk} ${sentence(str(rec(r.traps[0]).explain))}`.trim();
  }
  if (typeof r.verdict === "string" && Array.isArray(r.flags)) {
    const verdict = { tradeable: "looks fine to trade", watch: "suggests watching it before trading", avoid: "says avoid trading it" }[r.verdict] ?? r.verdict;
    // Scout v3 prices the buyer's size: say what it would really pay.
    const trade = rec(r.trade);
    const buy = rec(trade.buy);
    const priced = typeof trade.sizeUsd === "number" && str(trade.side) && typeof buy.averagePrice === "number"
      ? `A $${Math.round(trade.sizeUsd).toLocaleString("en-US")} buy of ${str(trade.side)} fills at ${Math.round(buy.averagePrice * 1_000) / 10} cents a share.`
      : "";
    return [`${lead}${name} ${verdict}.`, priced, sentence(str(rec(r.flags[0]).detail))].filter(Boolean).join(" ");
  }
  return null;
}

/// Where the message is read. The bell keeps "You paid 0.30 USDC": the site finds that figure and shows
/// it in the reader's own currency. Email and Telegram cannot, so `cash` writes it in that currency for them.
export type DeliveryPlace = "bell" | "message";

export function deliveryForJob(job: DeliverableJob, siteUrl: string, place: DeliveryPlace = "message", cash: MessageMoney = inUsDollars()): DeliveryMessage | null {
  // Only the job the person paid for; the agents it hired report through it.
  if (job.depth !== 0) return null;
  const site = siteUrl.replace(/\/+$/, "");
  const receipt = `${site}/r/${job.jobId}`;
  const name = job.providerLabel;
  const r = rec(job.result);
  const paid = job.charged === false ? "Nothing was charged." : place === "bell" ? `You paid ${formatUsdc(job.priceAtomic)} USDC.` : cash.credited(`You paid ${cash.show(job.priceAtomic)} in ${moneyName(job.network === "arc-testnet")}.`);

  if (job.state === "delivered") {
    if (typeof r.watchId === "string" && Array.isArray(r.markets)) {
      const n = r.markets.length;
      return {
        title: `${name} is watching ${n} ${n === 1 ? "market" : "markets"}`,
        body: `You will get an alert when a result is proposed, challenged or final. ${paid}`,
        href: `${site}/watch/${encodeURIComponent(r.watchId)}`,
        outcome: "watching",
      };
    }
    // A Lead job can end "delivered" with a refund inside its answer.
    if (r.ok === false && r.refunded === true) return refunded(name, r, receipt);
    // Or with no answer, when its refund did not go through.
    if (r.ok === false && r.refunded === false && job.charged !== false) return undelivered(name, receipt);
    // An answer that reads like instructions, or holds hidden text, is not repeated in a message.
    if (scanAnswer(job.result).flagged) return { title: `Your answer from ${name} needs a careful look`, body: `${ANSWER_WARNING} ${paid}`, href: receipt, outcome: "answered" };
    const text = answerText(name, r);
    return { title: `Your answer from ${name}`, body: `${text ?? "It is ready to read on Agon."} ${paid}`, href: receipt, outcome: "answered" };
  }
  if (job.state === "refunded") return refunded(name, r, receipt);
  if (job.state === "failed") {
    const code = str(r.error) || str(r.code);
    // The payment decides, not the reason: several failures can happen after the money moved.
    if (job.charged ?? code === "delivery_failed") return undelivered(name, receipt);
    return { title: `${name} did not run, and nothing was charged`, body: `${REASONS[code] ?? "It could not start."} You can try again on Agon.`, href: receipt, outcome: "not_charged" };
  }
  return null;
}

function undelivered(name: string, href: string): DeliveryMessage {
  return { title: `${name} was paid but did not deliver`, body: "The receipt shows the payment. Agon is checking what happened.", href, outcome: "not_delivered" };
}

function refunded(name: string, r: Record<string, unknown>, href: string): DeliveryMessage {
  const code = str(r.code) || str(r.error);
  return { title: `${name} could not finish, and you were refunded`, body: `${REASONS[code] ?? "It could not finish this job."} Your payment came back to your agent wallet.`, href, outcome: "refunded" };
}
