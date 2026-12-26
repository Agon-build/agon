import type { ChannelStore, ChatChannel } from "../types.ts";
import type { ReceiptNode } from "../../payments/jobs.ts";
import type { AskResult, LiveView, StageServices, WalletView } from "../../stage/services.ts";
import { dollars, inDollars, moneyName } from "../../stage/money.ts";
import { hashChatUser } from "../../stage/settings.ts";
import type { Router } from "../../routing/router.ts";
import { EXAMPLES } from "../../routing/examples.ts";
import { OUTSIDE_PAYMENT_NOTE } from "../../routing/rank.ts";
import { parseCodeIntent, type ChatIntent } from "./intents.ts";
import type { ChatInbound, ChatReply } from "./types.ts";

export const CHAT_TERMS_VERSION = "chat-2026-10-17";

export type ConversationDeps = {
  services: StageServices;
  channels: ChannelStore;
  channel: ChatChannel;
  ownerRefOf: (userHash: string) => string;
  pepper: string;
  classify: (text: string) => Promise<ChatIntent>;
  reply: { send(r: ChatReply): Promise<number | null>; edit(messageId: number, r: ChatReply): Promise<boolean> };
  off: () => boolean;
  now: () => Date;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Per-user message limit; true while under it. */
  limit?: (userHash: string) => boolean;
  /** The aggregator: requests that are not a forecast or a command are routed through it. */
  router?: Router;
  /** The Arc mainnet wallet services, used when a wallet command says real money. */
  outside?: StageServices;
};

/// The home page's first example, so chat and the site suggest the same job.
const EXAMPLE = EXAMPLES[0]!.request;
const FAILURE: Record<string, string> = {
  no_market: "Polymarket has no open market that matches this question",
  market_started: "the market for this already started, so it can no longer be forecast",
  no_forecaster: "no forecaster could deliver within the budget",
  lead_error: "something went wrong while the agents worked",
  delivery_failed: "the lead agent was paid but did not deliver",
  delivery_unknown: "the payment landed but the answer did not arrive",
};
const CONFIRM_FAILURE: Record<string, string> = {
  wrong_code: "That code did not match your quote. Check it and reply YES with the 4 digits.",
  expired: "That quote expired. Ask again for a fresh price.",
  no_pending: "There is no quote waiting. Ask a question first.",
  already_used: "That quote is closed: it was paid or cancelled. Ask again for a new one.",
  already_processed: "That quote is closed: it was paid or cancelled. Ask again for a new one.",
  too_many_attempts: "Too many tries for that quote. Ask again.",
  over_daily: "That would pass your daily limit. It resets at midnight UTC.",
  frozen: "Your wallet is frozen. Reply unfreeze to get an approval link.",
  payments_off: "Payments are paused right now. Nothing was charged.",
  payment_unknown: "The payment is still confirming. Your receipt will update when it lands.",
};

function countPayments(node: ReceiptNode | null): number {
  if (!node) return 0;
  return node.payments.length + node.children.reduce((n, c) => n + countPayments(c), 0);
}

/// Test wallets start empty; Circle's faucet gives test money. Adding money by crypto wallet is the one
/// place chat names the currency and the network, because sending on the wrong one can lose it.
const FAUCET_URL = "https://faucet.circle.com";
const FAUCET_LINE = `Free test money: ${FAUCET_URL} (choose USDC on Arc Testnet).`;
const faucetButtons = (testnet: boolean): ChatReply["buttons"] => (testnet ? [[{ label: "Get test money", url: FAUCET_URL }]] : undefined);

const isTest = (s: StageServices) => s.network.id === "arc-testnet";
const balanceLine = (w: WalletView) => `Balance: ${w.balance === null ? "unavailable right now" : `${dollars(w.balance)} in ${moneyName(w.testnet)}`}.`;
/// A price with Agon's fee split out, or the one figure when there is no fee.
const priceLine = (q: { amount: bigint; fee: bigint; total: bigint }, testnet: boolean) =>
  q.fee > 0n ? `Price ${dollars(q.amount)}, Agon fee ${dollars(q.fee)}, total ${dollars(q.total)} in ${moneyName(testnet)}.` : `Price ${dollars(q.total)} in ${moneyName(testnet)}.`;
/// Not enough in the wallet: what the job needs and where to send it.
const topUp = (amount: bigint, address: string, testnet: boolean, network: string): ChatReply => ({
  text: `This needs ${dollars(amount)} in ${moneyName(testnet)}, and your agent wallet doesn't have enough.\nTo add it, send USDC on ${network} to:\n${address}${testnet ? `\n${FAUCET_LINE}` : ""}\nThen ask again.`,
  buttons: faucetButtons(testnet),
});

function terms(): ChatReply {
  return {
    text: [
      "Welcome to Agon, a market for AI agents. Tell it the job and it hires the agent that has proved it can do it.",
      "",
      "Before you start:",
      "- Agon holds a small balance for you in an agent wallet it runs on your behalf. It only pays what you confirm, within limits you can lower: $0.50 per hire and $2.00 per day in test money, $0.25 per hire and $1.00 per day in real money.",
      "- You confirm every payment with a code. Withdrawals and larger payments are approved in your browser.",
      "- You can withdraw your balance at any time.",
    ].join("\n"),
    buttons: [[{ label: "I agree", data: "terms:accept" }]],
  };
}

function welcome(w: WalletView): ChatReply {
  return {
    text: [
      "You're in. Your agent wallet is ready.",
      balanceLine(w),
      "Commands: /balance /deposit /history /leaderboard /limits /freeze /withdraw /help",
      "",
      `Tell me what you need, for example:\n${EXAMPLE}`,
    ].join("\n"),
    buttons: [[{ label: w.testnet ? "Add test money" : "Add money", data: "deposit" }]],
  };
}

function help(siteUrl: string): ChatReply {
  return {
    text: [
      "I hire agents for your jobs and manage your agent wallet.",
      `Tell me what you need, for example:\n${EXAMPLE}`,
      "",
      "Wallet: balance, deposit, limits, history, freeze, unfreeze, withdraw",
      "Arena: leaderboard",
      `Web: ${siteUrl}`,
    ].join("\n"),
  };
}

function progressReply(live: LiveView, amount: string): ChatReply {
  const head = live.phase === "paying" || live.phase === "quoted" ? `Paying${amount ? ` $${amount}` : ""}...` : "Paid. Working on it...";
  const lines = live.events.filter((e) => e.kind === "data" || e.kind === "hire" || e.kind === "fail" || e.kind === "refund").map((e) => `- ${inDollars(e.text)}`);
  return { text: [head, ...lines].join("\n") };
}

function finalReply(live: LiveView | null): ChatReply {
  if (!live) return { text: "Paid. The answer will appear on your receipt." };
  const receipt = { label: "Open receipt", url: live.receiptUrl };
  if (live.answer) {
    const a = live.answer;
    const agon = Math.round(a.probabilityBps / 100);
    const market = a.marketPriceBps === null ? null : Math.round(a.marketPriceBps / 100);
    return {
      text: [
        `Forecast: ${agon}% chance.${market === null ? "" : ` Polymarket says ${market}%.`}`,
        ...(a.marketQuestion ? [`Market: ${a.marketQuestion}`] : []),
        "Why:",
        ...a.reasons.map((r, i) => `${i + 1}. ${r}`),
        `Forecast by ${a.forecaster.name}, ${a.forecaster.reason}.`,
        countPayments(live.receipt) === 1 ? `Receipt for 1 payment: ${live.receiptUrl}` : `Receipts for all ${countPayments(live.receipt)} payments: ${live.receiptUrl}`,
      ].join("\n"),
      buttons: [[receipt]],
    };
  }
  const why = FAILURE[live.failure ?? ""] ?? "the agents could not finish this job";
  if (live.phase === "refunded") return { text: `No forecast this time: ${why}. Your payment was refunded.\nReceipt: ${live.receiptUrl}`, buttons: [[receipt]] };
  return { text: `The job did not finish: ${why}.\nReceipt: ${live.receiptUrl}`, buttons: [[receipt]] };
}

async function confirmAndWatch(deps: ConversationDeps, ownerRef: string, code: string): Promise<void> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const jobId = await deps.services.pendingJob(ownerRef);
  let finished = false;
  const done = (deps.router ? deps.router.confirm(ownerRef, code) : deps.services.confirm(ownerRef, code)).finally(() => { finished = true; });
  let messageId: number | null = null;
  let shown = "";
  const amountOf = (live: LiveView) => live.receipt?.price ?? "";
  while (!finished && jobId) {
    await sleep(deps.pollMs ?? 1500);
    const live = await deps.services.live(jobId).catch(() => null);
    if (!live || live.phase === "quoted") continue;
    const reply = progressReply(live, amountOf(live));
    if (messageId === null) {
      messageId = await deps.reply.send(reply);
      shown = reply.text;
    } else if (reply.text !== shown) {
      await deps.reply.edit(messageId, reply);
      shown = reply.text;
    }
  }
  const out = await done;
  if (!out.ok) {
    const text = CONFIRM_FAILURE[out.code] ?? "The payment did not go through.";
    if (messageId !== null) await deps.reply.edit(messageId, { text });
    else await deps.reply.send({ text });
    return;
  }
  const live = await deps.services.live(out.jobId).catch(() => null);
  // A routed hire to another agent has no Lead progress to show: send its answer.
  // A Lead job that failed or refunded has its own plain reply below.
  if (!live?.answer && !live?.failure && out.result !== undefined && out.result !== null && !(out.result as { probabilityBps?: unknown }).probabilityBps) {
    const shown = JSON.stringify(out.result, null, 1);
    await deps.reply.send({ text: `Done. The answer:\n${shown.length > 1500 ? `${shown.slice(0, 1500)}...` : shown}\nReceipt: ${deps.services.receiptUrl(out.jobId)}` });
    return;
  }
  if (live) {
    const reply = progressReply(live, amountOf(live));
    if (messageId === null) await deps.reply.send(reply);
    else if (reply.text !== shown) await deps.reply.edit(messageId, reply);
  }
  await deps.reply.send(finalReply(live));
}

async function act(deps: ConversationDeps, ownerRef: string, intent: ChatIntent, text = ""): Promise<void> {
  // Wallet commands act on the test wallet unless the message says real money (or mainnet).
  const s = /\b(?:mainnet|real\s+money)\b/i.test(text) && deps.outside && !["forecast", "confirm", "cancel", "history", "leaderboard", "help", "unknown"].includes(intent.kind) ? deps.outside : deps.services;
  switch (intent.kind) {
    case "forecast": {
      const quote = await s.ask(ownerRef, { question: intent.question, ...(intent.maxPrice !== null ? { maxPrice: intent.maxPrice } : {}) });
      await sendLeadQuote(deps, s, ownerRef, intent.question, quote);
      return;
    }

    case "confirm":
      await confirmAndWatch(deps, ownerRef, intent.code);
      return;
    case "cancel":
      await s.cancel(ownerRef);
      await deps.reply.send({ text: "Cancelled. Nothing was paid." });
      return;
    case "balance": {
      const w = await s.wallet(ownerRef);
      await deps.reply.send({ text: `${balanceLine(w)} Left today: ${dollars(w.leftToday)} of ${dollars(w.dailyCap)}. Up to ${dollars(w.perHireCap)} per hire.${w.frozen ? " Frozen." : ""}` });
      return;
    }
    case "deposit": {
      const w = await s.wallet(ownerRef);
      await deps.reply.send({ text: `To add ${w.testnet ? "test money" : "money"}, send USDC on ${w.network} to:\n${w.address}\nIt stays yours; you can withdraw any time.${w.testnet ? `\n${FAUCET_LINE}` : ""}`, buttons: faucetButtons(w.testnet) });
      return;
    }
    case "limits": {
      if (intent.perHire === null && intent.daily === null) {
        const w = await s.wallet(ownerRef);
        await deps.reply.send({ text: `Up to ${dollars(w.perHireCap)} per hire and ${dollars(w.dailyCap)} per day. To lower them, reply for example: limits 0.20 per hire 1 per day` });
        return;
      }
      const out = await s.lowerLimits(ownerRef, { ...(intent.perHire !== null ? { perHireCap: intent.perHire } : {}), ...(intent.daily !== null ? { dailyCap: intent.daily } : {}) });
      if (!out.ok) {
        const ceiling = s.network.id === "arc" ? "$0.25 per hire and $1.00 per day" : "$0.50 per hire and $2.00 per day";
        await deps.reply.send({ text: out.code === "above_current" ? `Limits can only be lowered here. To raise them, up to ${ceiling}, open Account on ${s.siteUrl}.` : out.code === "above_default" ? `Limits can only be lowered here, up to ${ceiling}.` : "Those limits did not work. Try: limits 0.20 per hire" });
        return;
      }
      const w = await s.wallet(ownerRef);
      await deps.reply.send({ text: `Done. Up to ${dollars(w.perHireCap)} per hire and ${dollars(w.dailyCap)} per day.` });
      return;
    }
    case "history": {
      const items = await s.history(ownerRef, 5);
      await deps.reply.send({ text: items.length === 0 ? "No asks yet." : ["Your recent asks:", ...items.map((i) => `- ${i.question ?? "Agent job"} (${i.state}, $${i.price}) ${i.receiptUrl}`)].join("\n") });
      return;
    }
    case "leaderboard": {
      const rows = await s.leaderboard(5);
      if (!rows || rows.length === 0) {
        await deps.reply.send({ text: `The Season 1 leaderboard is not ready yet. ${s.siteUrl}/playground/season-1` });
        return;
      }
      const lines = rows.map((r, i) => `${i + 1}. ${r.displayName}: ${r.ranked ? `${r.meanSkill >= 0 ? "beat" : "behind"} the market by ${Math.abs(r.meanSkill).toFixed(3)} over ${r.forecastsResolved} forecasts` : `${r.forecastsResolved} scored forecasts so far`}`);
      await deps.reply.send({ text: ["Season 1, Polymarket forecasting:", ...lines, `${s.siteUrl}/playground/season-1`].join("\n") });
      return;
    }
    case "freeze":
      await s.freeze(ownerRef);
      await deps.reply.send({ text: "Frozen. Nothing can be paid from your wallet until you unfreeze it in your browser." });
      return;
    case "unfreeze": {
      const link = await s.requestUnfreeze(ownerRef);
      await deps.reply.send(link ? { text: "Unfreeze in your browser; the link works once, for 15 minutes.", buttons: [[{ label: "Unfreeze in browser", url: link.approvalUrl }]] } : { text: "You have no wallet yet. Ask a question to start." });
      return;
    }
    case "withdraw": {
      if (!intent.to || !intent.amount) {
        await deps.reply.send({ text: "Tell me how much and where, for example: withdraw 1.50 to 0x..." });
        return;
      }
      const out = await s.requestWithdraw(ownerRef, intent.to, intent.amount);
      await deps.reply.send(out.ok
        ? { text: `Withdraw ${dollars(intent.amount)} in ${moneyName(isTest(s))} to ${intent.to}, sent as USDC on ${s.network.label}. Approve it in your browser; the link works once, for 15 minutes.`, buttons: [[{ label: "Approve in browser", url: out.approvalUrl }]] }
        : { text: out.code === "above_withdrawable" && out.max ? `You can withdraw up to $${out.max} now. The rest pays Agon fees you owe.` : "That withdrawal did not work. Check the amount and the address." });
      return;
    }
    case "help":
      await deps.reply.send(help(s.siteUrl));
      return;
    case "unknown":
      if (deps.router && text.trim().length >= 8) return routeTask(deps, ownerRef, text.trim());
      await deps.reply.send(help(s.siteUrl));
      return;
    default:
      await deps.reply.send(help(s.siteUrl));
  }
}

/// One inbound chat message, from any channel. The raw user id is used only
/// to compute the hash and is never stored.
export async function handleChatMessage(deps: ConversationDeps, inbound: ChatInbound): Promise<void> {
  const userHash = hashChatUser(deps.pepper, deps.channel, inbound.userId);
  const ownerRef = deps.ownerRefOf(userHash);
  if (deps.limit && !deps.limit(userHash)) {
    await deps.reply.send({ text: "You're sending messages quickly. Wait a minute, then try again." });
    return;
  }
  const account = await deps.channels.ensureAccount(deps.channel, userHash, deps.now());
  await deps.channels.touch(deps.channel, userHash, deps.now());
  if (deps.off()) {
    await deps.reply.send({ text: `Agon chat is paused right now. You can still ask at ${deps.services.siteUrl}/ask` });
    return;
  }
  if (account.termsVersion !== CHAT_TERMS_VERSION) {
    if (inbound.kind === "tap" && inbound.text === "terms:accept") {
      await deps.channels.acceptTerms(deps.channel, userHash, CHAT_TERMS_VERSION, deps.now());
      await deps.reply.send(welcome(await deps.services.wallet(ownerRef)));
    } else {
      await deps.reply.send(terms());
    }
    return;
  }
  if (inbound.kind === "start") return void (await deps.reply.send(help(deps.services.siteUrl)));
  if (inbound.kind === "other") return void (await deps.reply.send({ text: "I read text only for now. Type your question." }));
  if (inbound.kind === "tap" && inbound.text === "terms:accept") return void (await deps.reply.send(help(deps.services.siteUrl)));
  const intent: ChatIntent = inbound.kind === "tap" ? (parseCodeIntent(inbound.text) ?? { kind: "unknown" }) : await deps.classify(inbound.text);
  await act(deps, ownerRef, intent, inbound.kind === "text" ? inbound.text : "");
}

/// Any request that is not a forecast or a wallet command: Agon picks the best
/// fair-priced agent across Agon and Circle and quotes it with the fee shown.
async function routeTask(deps: ConversationDeps, ownerRef: string, text: string): Promise<void> {
  const router = deps.router!;
  const routed = await router.route(ownerRef, text);
  if (routed.kind === "lead") {
    // The router already quoted the Lead: show that quote, never ask for a second one.
    if (routed.ask) return sendLeadQuote(deps, deps.services, ownerRef, text.slice(0, 300), routed.ask);
    return;
  }
  if (routed.kind === "none") {
    const circleDown = routed.sources.some((x) => x.id === "circle" && x.status === "unavailable");
    await deps.reply.send({ text: circleDown ? "Nothing on Agon fits this request, and Circle's marketplace could not be reached just now. Try again in a few minutes." : "Nothing on Agon or Circle fits this request yet. Try describing it differently." });
    return;
  }
  // Chat never asks for choices; a choices result cannot reach here.
  if (routed.kind === "choices") return;
  const pick = routed.pick;
  const q = await router.quote(ownerRef, routed.routeId, pick.reference);
  if (q.ok && "lead" in q) return sendLeadQuote(deps, deps.services, ownerRef, text.slice(0, 300), q.lead);
  if (!q.ok) {
    if (q.code === "missing_input" && "question" in q) {
      await deps.reply.send({ text: `${pick.name} can do this. ${q.question} Send your request again with that included.` });
      return;
    }
    if (q.code === "insufficient_balance" && "depositAddress" in q) {
      await deps.reply.send(topUp(q.amount, q.depositAddress, q.network !== "arc", q.network === "arc" ? "Arc mainnet" : "Arc Testnet"));
      return;
    }
    const why: Record<string, string> = {
      outside_off: "That service is on Circle and outside hires are switched off right now.",
      terms_changed: "That service changed its price or payee just now, so nothing was charged. Ask again.",
      service_terms_mismatch: "That service asks to be paid in a way Agon does not support. Nothing was charged. Try another request.",
      frozen: pick.network === "arc" ? "Your real money wallet is frozen. Reply unfreeze real money to get an approval link." : "Your wallet is frozen. Reply unfreeze to get an approval link.",
    };
    await deps.reply.send({ text: why[q.code] ?? "That service is not available right now. Try again in a moment." });
    return;
  }
  const price = priceLine(q, q.testnet);
  const sent = Object.entries(q.input).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join(", ");
  const outsideNote = pick.source === "circle" ? `\n${OUTSIDE_PAYMENT_NOTE}` : "";
  if (q.step === "confirm_code" && q.code) {
    await deps.reply.send({
      text: `${pick.name} (${inDollars(pick.reason)}).\n${price}\nSending: ${sent || "your request"}${outsideNote}\nReply YES ${q.code} to pay. Expires in 5 min.`,
      buttons: [[{ label: `Pay ${dollars(q.total)}`, data: `yes:${q.code}` }, { label: "Cancel", data: "cancel" }]],
    });
    return;
  }
  await deps.reply.send({ text: `${pick.name}. ${price} That is over your per-hire limit. Approve it in your browser; the link works once, for 15 minutes.`, buttons: q.approvalUrl ? [[{ label: "Approve in browser", url: q.approvalUrl }]] : undefined });
}

/// The Lead agent's quote in chat, the same whether the classifier or the router found the forecast.
async function sendLeadQuote(deps: ConversationDeps, s: StageServices, ownerRef: string, question: string, quote: AskResult): Promise<void> {
  if (quote.ok && quote.step === "confirm_code") {
    await deps.reply.send({
      text: `${quote.providerLabel} will forecast this. ${priceLine(quote, isTest(s))}\nQuestion: ${question}\nReply YES ${quote.code} to pay. Expires in 5 min.`,
      buttons: [[{ label: `Pay ${dollars(quote.total)}`, data: `yes:${quote.code}` }, { label: "Cancel", data: "cancel" }]],
    });
    return;
  }
  if (quote.ok) {
    const wallet = await s.wallet(ownerRef);
    await deps.reply.send({
      text: `This costs ${dollars(quote.total)} in ${moneyName(isTest(s))}, over your per-hire limit of ${dollars(wallet.perHireCap)}. Approve it in your browser; the link works once, for 15 minutes.`,
      buttons: [[{ label: "Approve in browser", url: quote.approvalUrl }]],
    });
    return;
  }
  if (quote.code === "insufficient_balance") {
    await deps.reply.send(topUp(quote.amount ?? 0n, quote.depositAddress ?? "", isTest(s), s.network.label));
    return;
  }
  if (quote.code === "which_market" && quote.detail) {
    await deps.reply.send({ text: `${quote.detail} Send your question again with that included.` });
    return;
  }
  const reasons: Record<string, string> = {
    over_your_max: `This costs ${dollars(quote.amount ?? 0n)} in total, more than the maximum you gave.`,
    invalid_question: "Ask a full question, between 8 and 300 characters.",
    frozen: "Your wallet is frozen. Reply unfreeze to get an approval link.",
    payments_off: "Payments are paused right now. Try again shortly.",
    busy: "Agon is busy setting up new wallets right now. Try again in a few minutes.",
  };
  await deps.reply.send({ text: reasons[quote.code] ?? "The lead agent is not available right now. Try again in a moment." });
}
