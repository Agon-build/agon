import type { Address, Hex } from "viem";

import { agonNetwork } from "../../src/agon/network.ts";
import type { ModelProvider, ProviderResult } from "../../src/agon/models/provider.ts";
import { createModelService, type ModelsSettings } from "../../src/agon/models/service.ts";
import type { SettleResult, SignedPayment, UptoTerms, UsagePayments } from "../../src/agon/models/usage-payment.ts";
import { MemoryModelStore } from "./models-memory-store.ts";
import { MemoryPaymentsStore } from "./payments-memory-store.ts";

export const T0 = new Date("2026-12-22T12:00:00.000Z");
export const ALICE = "op:0x00000000000000000000000000000000000000a1";
export const BOB = "op:0x00000000000000000000000000000000000000b0";
export const WALLET = "0x1111111111111111111111111111111111111111" as Address;
export const SELLER = "0x2222222222222222222222222222222222222222" as Address;
export const TX = `0x${"66".repeat(32)}` as Hex;
export const TEXT = "Héllo 👋\n\nمرحبا  two spaces";
export const network = agonNetwork("arc-testnet");
export const answer = (over: Partial<Extract<ProviderResult, { kind: "answer" }>> = {}): ProviderResult =>
  ({ kind: "answer", text: "A fine reply", stopReason: "end_turn", inputTokens: 200, outputTokens: 120, requestId: "req_1", ...over });

/// The service on memory stores, with Circle and Anthropic played by the test.
/// Work after a confirm waits in `jobs` until `finish()`.
export async function world(over: { settings?: Partial<ModelsSettings>; wallet?: boolean } = {}) {
  let now = T0;
  const store = new MemoryModelStore();
  const payments = new MemoryPaymentsStore();
  const logs: string[] = [];
  const jobs: (() => Promise<void>)[] = [];
  const ran: { model: string; text: string; maxTokens: number }[] = [];
  const counted: string[] = [];
  const settled: bigint[] = [];
  const s = {
    accepted: true, balance: 2_000_000n as bigint | null, tokens: 200, newWallets: true,
    result: answer() as ProviderResult | (() => Promise<ProviderResult>),
    settle: (amount: bigint): SettleResult => ({ state: "completed", txHash: TX, amount }),
    status: { state: "unknown", detail: "x" } as SettleResult,
    used: false as boolean | null, verify: { ok: true } as { ok: true } | { ok: false; reason: string }, signFails: false, countFails: false,
  };
  const makeWallet = async (ownerRef: string) => payments.insertBudgetWallet({
    ownerRef, network: "arc-testnet", walletId: `w-${ownerRef}`, address: WALLET, perHireCap: 500_000n, dailyCap: 2_000_000n, frozen: false, createdAt: now });
  if (over.wallet !== false) { await makeWallet(ALICE); await makeWallet(BOB); }

  const provider: ModelProvider = {
    count: async ({ text }) => { counted.push(text); if (s.countFails) throw new Error("token count failed: http_500"); return s.tokens; },
    run: async (i) => { ran.push(i); return typeof s.result === "function" ? s.result() : s.result; },
  };
  const usage: UsagePayments = {
    terms: async ({ payTo, maximum }) => ({ scheme: "upto", network: network.caip2, amount: maximum.toString(), asset: network.usdc, payTo, maxTimeoutSeconds: 300, extra: { name: "USDC", version: "2", assetTransferMethod: "permit2", facilitatorAddress: SELLER } }) as UptoTerms,
    sign: async ({ terms }) => {
      if (s.signFails) throw new Error("refused to sign: wrong chain");
      const deadline = new Date(now.getTime() + 300_000);
      return { payment: { x402Version: 2, accepted: terms, payload: { signature: "0xSIGNATURE" } } as unknown as SignedPayment, nonce: 7n, deadline };
    },
    verify: async () => s.verify,
    settle: async (_p, amount) => { settled.push(amount); return s.settle(amount); },
    status: async () => s.status,
    signatureUsed: async () => s.used,
  };
  const settings: ModelsSettings = { accepting: true, reason: null, payTo: SELLER, fee: 5_000n, dailyProviderCost: 2_000_000n, testers: null, ...over.settings };
  const service = createModelService({
    store, payments, usage, provider, settings, network, ensureWallet: makeWallet, balanceOf: async () => s.balance,
    termsAccepted: async () => s.accepted, newWalletAllowed: () => s.newWallets, now: () => now, log: (m) => logs.push(m), defer: (work) => { jobs.push(work); },
  });
  const finish = async () => { for (const job of jobs.splice(0)) await job(); };
  const spent = (ownerRef = ALICE) => payments.dailySpent(`budget:${ownerRef}`, "arc-testnet", T0);
  const quote = async (ownerRef = ALICE, replyLimit = 600) => {
    const q = await service.quote(ownerRef, { model: "claude-haiku-5-5", text: TEXT, replyLimit });
    if (!q.ok) throw new Error(`quote refused: ${q.code}`);
    return q.request;
  };
  /** Quote, confirm and run to the end. */
  const buy = async (ownerRef = ALICE) => {
    const q = await quote(ownerRef);
    const c = await service.confirm(ownerRef, q.id);
    if (!c.ok) throw new Error(`confirm refused: ${c.code}`);
    await finish();
    return (await store.get(q.id))!;
  };
  return { s, store, payments, usage, service, logs, jobs, ran, counted, settled, finish, spent, quote, buy, settings, advance: (seconds: number) => { now = new Date(now.getTime() + seconds * 1000); }, now: () => now };
}
