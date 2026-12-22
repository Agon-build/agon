/// Owner-run check on Arc Testnet: can an Agon agent wallet sign a maximum and
/// be charged only what a request used? Uses Circle's Facilitator Service with
/// the x402 `upto` scheme (developers.circle.com/facilitator-service, read
/// 2026-12-22) and two wallets made for this check only.
///
/// Usage: npx tsx scripts/usage-payment-check.ts            wallets, terms and /verify; charges nothing
///        npx tsx scripts/usage-payment-check.ts --yes      also settles, 0.012345 test USDC
///        npx tsx scripts/usage-payment-check.ts --offline  no keys, no network: payload and guard only
///
/// Arc Testnet only: it stops unless the Circle key is a test key and the RPC
/// reports chain 5042002. Prints addresses, amounts and hashes, never keys.
import { randomBytes } from "node:crypto";

import { UptoEvmScheme } from "@x402/evm/upto/client";
import { createPublicClient, erc20Abi, formatUnits, getAddress, http, isAddressEqual, parseEventLogs, recoverTypedDataAddress, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { agonNetwork, explorerTxUrl } from "../src/agon/network.ts";

const network = agonNetwork("arc-testnet");
const FACILITATOR = "https://api.circle.com/v1/facilitator/x402";
const PERMIT2: Address = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
const UPTO_PROXY: Address = "0x4020A4f3b7b90ccA423B9fabCc0CE57C6C240002";
const MAXIMUM = 50_000n; // 0.05 USDC, what the buyer signs
const ACTUAL = 12_345n; // 0.012345 USDC, what the request "used"
const TIMEOUT_SECONDS = 300;
const RESOURCE = { url: "https://api.agon.surf/agon/usage-payment-check", description: "Agon usage payment check", mimeType: "application/json" };

const usdc = (v: bigint) => `${formatUnits(v, 6)} USDC`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Terms = {
  scheme: "upto";
  network: `eip155:${number}`;
  amount: string;
  asset: Address;
  payTo: Address;
  maxTimeoutSeconds: number;
  extra: { name: string; version: string; assetTransferMethod: string; facilitatorAddress: Address };
};
type Typed = { domain: Record<string, unknown>; types: Record<string, unknown>; primaryType: string; message: Record<string, any> };
type Signer = {
  address: Address;
  signTypedData: (typed: any) => Promise<Hex>;
  readContract: (args: any) => Promise<unknown>;
};

const results: { name: string; ok: boolean; detail: string }[] = [];
function record(name: string, ok: boolean, detail: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
}

/// Refuses every document except the two this payment needs, with every field
/// that moves money compared to the terms. The wallet signs nothing else.
function assertExpected(typed: Typed, buyer: Address, terms: Terms) {
  const refuse = (why: string): never => { throw new Error(`refused to sign: ${why}`); };
  const { domain, message: m, primaryType } = typed;
  const now = BigInt(Math.floor(Date.now() / 1000));
  if (Number(domain.chainId) !== network.chainId) refuse("wrong chain");
  if (BigInt(m.deadline) > now + BigInt(terms.maxTimeoutSeconds) + 5n) refuse("deadline too far away");
  const contract = domain.verifyingContract as Address;
  if (primaryType === "PermitWitnessTransferFrom") {
    if (!isAddressEqual(contract, PERMIT2)) refuse("not the Permit2 contract");
    if (!isAddressEqual(m.permitted.token, network.usdc)) refuse("not USDC");
    if (BigInt(m.permitted.amount) !== BigInt(terms.amount)) refuse("maximum differs from the terms");
    if (!isAddressEqual(m.spender, UPTO_PROXY)) refuse("unknown spender");
    if (!isAddressEqual(m.witness.to, terms.payTo)) refuse("wrong recipient");
    if (!isAddressEqual(m.witness.facilitator, terms.extra.facilitatorAddress)) refuse("wrong facilitator");
  } else if (primaryType === "Permit") {
    if (!isAddressEqual(contract, network.usdc)) refuse("not the USDC contract");
    if (!isAddressEqual(m.owner, buyer)) refuse("wrong owner");
    if (!isAddressEqual(m.spender, PERMIT2)) refuse("permit is not for Permit2");
    if (BigInt(m.value) !== BigInt(terms.amount)) refuse("permit differs from the maximum");
  } else refuse(`unexpected document ${primaryType}`);
}

function guarded(signer: Signer, terms: Terms): Signer {
  return {
    ...signer,
    signTypedData: async (typed) => {
      assertExpected(typed as Typed, signer.address, terms);
      return signer.signTypedData(typed);
    },
  };
}

/// One signed payment: the Permit2 maximum, plus a permit for the same amount
/// so the buyer needs no transaction and no gas.
async function signMaximum(signer: Signer, terms: Terms) {
  const client = new UptoEvmScheme(guarded(signer, terms) as never);
  const signed = await client.createPaymentPayload(2, terms as never, { extensions: { eip2612GasSponsoring: {} } } as never);
  return {
    x402Version: 2,
    resource: RESOURCE,
    accepted: terms,
    payload: signed.payload as { signature: Hex; permit2Authorization: Record<string, any> },
    extensions: {
      ...((signed as { extensions?: Record<string, any> }).extensions ?? {}),
      "payment-identifier": { info: { required: true, id: `pay_${randomBytes(12).toString("hex")}` } },
    } as Record<string, any>,
  };
}
type Payment = Awaited<ReturnType<typeof signMaximum>>;

const WITNESS_TYPES = {
  PermitWitnessTransferFrom: [
    { name: "permitted", type: "TokenPermissions" }, { name: "spender", type: "address" }, { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" }, { name: "witness", type: "Witness" },
  ],
  TokenPermissions: [{ name: "token", type: "address" }, { name: "amount", type: "uint256" }],
  Witness: [{ name: "to", type: "address" }, { name: "facilitator", type: "address" }, { name: "validAfter", type: "uint256" }],
} as const;

function recoverPayer(p: { signature: Hex; permit2Authorization: Record<string, any> }) {
  const a = p.permit2Authorization;
  return recoverTypedDataAddress({
    domain: { name: "Permit2", chainId: network.chainId, verifyingContract: PERMIT2 },
    types: WITNESS_TYPES,
    primaryType: "PermitWitnessTransferFrom",
    message: {
      permitted: { token: a.permitted.token, amount: BigInt(a.permitted.amount) },
      spender: a.spender, nonce: BigInt(a.nonce), deadline: BigInt(a.deadline),
      witness: { to: a.witness.to, facilitator: a.witness.facilitator, validAfter: BigInt(a.witness.validAfter) },
    },
    signature: p.signature,
  });
}

async function offline() {
  // The signed example on Circle's settle page. Recovering its buyer proves our
  // document layout is the one Circle checks.
  const example = {
    signature: "0xc73bf42ff0307a07972c5d07349a289d34270ad4298454b66c41a1fbe6a5a13e22f516c1cc85c884e41d77db7ea4c6a8b1b8271c1012022962e5af0601a52e341b" as Hex,
    permit2Authorization: {
      permitted: { token: network.usdc, amount: "5000000" }, spender: UPTO_PROXY, nonce: "1791399400123456", deadline: "1791400300",
      witness: { to: "0x7c3ea945Fc4253255d8260fc18c2dee3D8C5dD3A", facilitator: "0x2240278661b83f55D31B2506F77266f6fFd21D55", validAfter: "1791399400" },
    },
  };
  const exampleBuyer = await recoverPayer(example);
  record("layout matches Circle's example", isAddressEqual(exampleBuyer, "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"), exampleBuyer);

  const account = privateKeyToAccount(generatePrivateKey()); // thrown away, never funded
  const seller = privateKeyToAccount(generatePrivateKey()).address;
  const terms = makeTerms(seller, "0x2240278661b83f55D31B2506F77266f6fFd21D55", { name: "USDC", version: "2" });
  const signer: Signer = {
    address: account.address,
    signTypedData: (typed) => account.signTypedData(typed),
    readContract: async () => 0n, // allowance 0 and permit nonce 0, as for a new wallet
  };
  const payment = await signMaximum(signer, terms);
  record("payment recovers to the buyer", isAddressEqual(await recoverPayer(payment.payload), account.address), account.address);
  const permit = payment.extensions.eip2612GasSponsoring?.info;
  record("permit is for the maximum only", permit?.amount === terms.amount && isAddressEqual(permit.spender, PERMIT2), `${permit?.amount} to ${permit?.spender}`);

  const a = payment.payload.permit2Authorization;
  const good: Typed = { domain: { chainId: network.chainId, verifyingContract: PERMIT2 }, types: {}, primaryType: "PermitWitnessTransferFrom", message: a };
  const permitDoc: Typed = {
    domain: { chainId: network.chainId, verifyingContract: network.usdc }, types: {}, primaryType: "Permit",
    message: { owner: account.address, spender: PERMIT2, value: terms.amount, deadline: a.deadline },
  };
  const refused = (doc: Typed) => { try { assertExpected(doc, account.address, terms); return false; } catch { return true; } };
  const bad: [string, Typed][] = [
    ["mainnet chain", { ...good, domain: { ...good.domain, chainId: 5042 } }],
    ["higher maximum", { ...good, message: { ...a, permitted: { ...a.permitted, amount: String(MAXIMUM + 1n) } } }],
    ["other token", { ...good, message: { ...a, permitted: { ...a.permitted, token: seller } } }],
    ["other spender", { ...good, message: { ...a, spender: seller } }],
    ["other recipient", { ...good, message: { ...a, witness: { ...a.witness, to: account.address } } }],
    ["other facilitator", { ...good, message: { ...a, witness: { ...a.witness, facilitator: seller } } }],
    ["long deadline", { ...good, message: { ...a, deadline: String(Number(a.deadline) + 86_400) } }],
    ["unlimited permit", { ...permitDoc, message: { ...permitDoc.message, value: String(2n ** 256n - 1n) } }],
    ["permit to a stranger", { ...permitDoc, message: { ...permitDoc.message, spender: seller } }],
    ["unknown document", { ...good, primaryType: "TransferWithAuthorization" }],
  ];
  const slipped = bad.filter(([, doc]) => !refused(doc)).map(([name]) => name);
  record("guard accepts the right documents", !refused(good) && !refused(permitDoc), "payment and permit");
  record("guard refuses the wrong ones", slipped.length === 0, slipped.length ? `signed: ${slipped.join(", ")}` : `${bad.length} refused`);
}

function makeTerms(payTo: Address, facilitatorAddress: Address, extra: { name: string; version: string }): Terms {
  return {
    scheme: "upto", network: network.caip2, amount: MAXIMUM.toString(), asset: network.usdc, payTo: getAddress(payTo), maxTimeoutSeconds: TIMEOUT_SECONDS,
    extra: { name: extra.name, version: extra.version, assetTransferMethod: "permit2", facilitatorAddress: getAddress(facilitatorAddress) },
  };
}

async function online(pay: boolean) {
  // Loaded here so --offline needs no settings at all.
  await import("dotenv/config");
  const { config } = await import("../src/config/index.ts");
  const { createAgonWallet, seedTestnetUsdc, signTypedDataJson } = await import("../src/chain/circleDev.ts");
  const { stableUuid } = await import("../src/agon/playground/seasons/committer.ts");

  const apiKey = config.circle.apiKey ?? "";
  if (!apiKey.startsWith("TEST_API_KEY:")) throw new Error("CIRCLE_API_KEY is not a test key; this check is for Arc Testnet only");
  const chain = createPublicClient({ transport: http(network.rpcHttp[0]) });
  const chainId = await chain.getChainId();
  if (chainId !== network.chainId) throw new Error(`the RPC reports chain ${chainId}, expected ${network.chainId}`);

  /// 503 means Circle is busy and nothing happened, so only that is retried.
  async function circle(path: string, body?: unknown): Promise<{ status: number; body: any }> {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`${FACILITATOR}${path}`, {
        method: body ? "POST" : "GET",
        headers: { authorization: `Bearer ${apiKey}`, ...(body ? { "content-type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(60_000),
      });
      const text = await response.text();
      let parsed: any;
      try { parsed = JSON.parse(text); } catch { parsed = { raw: text.slice(0, 300) }; }
      if (response.status !== 503 || attempt === 4) return { status: response.status, body: parsed };
      await sleep(attempt * 2_000);
    }
  }
  const settle = (payment: Payment, amount: bigint) =>
    circle("/settle", { x402Version: 2, paymentPayload: payment, paymentRequirements: { ...payment.accepted, amount: amount.toString() } });
  const balanceOf = (address: Address) => chain.readContract({ address: network.usdc, abi: erc20Abi, functionName: "balanceOf", args: [address] });

  const make = (role: string) => {
    const refId = `agon-usage-payment-check-${role}`;
    return createAgonWallet({ refId, idempotencyKey: stableUuid(refId), circleChain: "ARC-TESTNET" });
  };
  const buyer = await make("buyer");
  const seller = await make("seller");
  console.log(`buyer  ${buyer.address}\nseller ${seller.address}`);

  let balance = await balanceOf(buyer.address);
  if (balance < MAXIMUM) {
    const { requested } = await seedTestnetUsdc(buyer.address);
    for (let i = 0; requested && balance < MAXIMUM && i < 30; i++) { await sleep(2_000); balance = await balanceOf(buyer.address); }
  }
  if (balance < MAXIMUM) {
    console.log(`\nThe buyer holds ${usdc(balance)} and needs ${usdc(MAXIMUM)}. Send test USDC on Arc Testnet to ${buyer.address} from https://faucet.circle.com, then run this again.`);
    process.exit(2);
  }

  const supported = await circle("/supported");
  const kind = (supported.body.kinds ?? []).find((k: any) => k.scheme === "upto" && k.network === network.caip2);
  if (!kind) throw new Error("Circle does not list upto on Arc Testnet right now");
  if (!isAddressEqual(kind.asset, network.usdc)) throw new Error("Circle lists a different asset than USDC");
  const signers: string[] = supported.body.signers?.[network.caip2] ?? [];
  if (!signers.some((s) => isAddressEqual(s as Address, kind.extra.facilitatorAddress))) throw new Error("the facilitator address is not in Circle's signer list");
  const terms = makeTerms(seller.address, kind.extra.facilitatorAddress, kind.extra);

  const DOMAIN = [["name", "string"], ["version", "string"], ["chainId", "uint256"], ["verifyingContract", "address"]] as const;
  const signer: Signer = {
    address: getAddress(buyer.address),
    readContract: (args) => chain.readContract(args),
    // Same document shape the hire path sends to Circle (payments/guarded-signer.ts).
    signTypedData: (typed) => signTypedDataJson(buyer.walletId, JSON.stringify(
      { types: { EIP712Domain: DOMAIN.filter(([n]) => typed.domain[n] !== undefined).map(([name, type]) => ({ name, type })), ...typed.types }, domain: typed.domain, primaryType: typed.primaryType, message: typed.message },
      (_key, value) => (typeof value === "bigint" ? value.toString() : value),
    )),
  };

  const before = { buyer: balance, seller: await balanceOf(seller.address) };
  console.log(`buyer holds ${usdc(before.buyer)}, seller holds ${usdc(before.seller)}\nmaximum ${usdc(MAXIMUM)}, charge ${usdc(ACTUAL)}, facilitator ${terms.extra.facilitatorAddress}\n`);

  const payment = await signMaximum(signer, terms);
  record("agent wallet signed the maximum", isAddressEqual(await recoverPayer(payment.payload), buyer.address), "signature recovers to the buyer");
  const verified = await circle("/verify", { x402Version: 2, paymentPayload: payment, paymentRequirements: terms });
  record("Circle accepts the maximum", verified.status === 200 && verified.body.isValid === true, `HTTP ${verified.status} ${JSON.stringify(verified.body).slice(0, 300)}`);
  if (verified.body.isValid !== true) return;
  if (!pay) { console.log("\nNothing was charged. Add --yes to settle."); return; }

  /// Balances can lag a block on a public RPC, so wait for the expected value
  /// and report whatever is there at the end.
  async function moved(expected: bigint) {
    let out = 0n, into = 0n;
    for (let i = 0; i < 10; i++) {
      const [b, s] = await Promise.all([balanceOf(buyer.address), balanceOf(seller.address)]);
      out = before.buyer - b; into = s - before.seller;
      if (out === expected && into === expected) break;
      await sleep(1_500);
    }
    return { ok: out === expected && into === expected, text: `buyer paid ${usdc(out)}, seller received ${usdc(into)}` };
  }

  let first = await settle(payment, ACTUAL);
  const paymentId = first.body?.extensions?.["settlement-status"]?.paymentId as string | undefined;
  if (first.body?.errorReason === "settlement_pending" && paymentId) {
    console.log(`settlement pending, payment ${paymentId}; waiting`);
    // The same request returns the original payment, so this cannot charge twice.
    for (let i = 0; i < 20 && first.body?.errorReason === "settlement_pending"; i++) { await sleep(3_000); first = await settle(payment, ACTUAL); }
  }
  const hash = first.body?.transaction as Hex | undefined;
  record("charged the actual amount", first.body?.success === true && first.body.amount === ACTUAL.toString(), `HTTP ${first.status} ${JSON.stringify(first.body).slice(0, 400)}`);
  if (first.body?.success !== true || !hash) {
    console.log("\nThe outcome is not a success. Balances now:", (await moved(0n)).text);
    return;
  }
  const receipt = await chain.waitForTransactionReceipt({ hash, timeout: 60_000 });
  const transfers = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs })
    .filter((l) => isAddressEqual(l.address, network.usdc) && isAddressEqual(l.args.from, buyer.address));
  const only = transfers[0];
  record("one transfer on chain, for that amount",
    receipt.status === "success" && transfers.length === 1 && !!only && isAddressEqual(only.args.to, seller.address) && only.args.value === ACTUAL,
    explorerTxUrl(network, hash));
  const afterFirst = await moved(ACTUAL);
  record("balances moved by exactly the charge", afterFirst.ok, afterFirst.text);

  const again = await settle(payment, MAXIMUM);
  const afterRepeat = await moved(ACTUAL);
  record("settling the same payment again charges nothing more", afterRepeat.ok, `HTTP ${again.status}, amount ${again.body?.amount ?? again.body?.message ?? "none"}; ${afterRepeat.text}`);

  const second = await signMaximum(signer, terms);
  const over = await settle(second, MAXIMUM + 1n);
  const afterOver = await moved(ACTUAL);
  record("a charge over the maximum is refused", over.body?.success !== true && afterOver.ok, `HTTP ${over.status} ${over.body?.errorReason ?? over.body?.message ?? ""}; ${afterOver.text}`);

  const zero = await settle(second, 0n);
  const afterZero = await moved(ACTUAL);
  record("a failed request can cost nothing", zero.body?.success === true && !zero.body.transaction && afterZero.ok, `HTTP ${zero.status}, amount ${zero.body?.amount ?? "none"}; ${afterZero.text}`);

  const allowance = await chain.readContract({ address: network.usdc, abi: erc20Abi, functionName: "allowance", args: [buyer.address, PERMIT2] });
  console.log(`\nPermit2 allowance left on the buyer's USDC: ${usdc(allowance)}`);
}

const flags = process.argv.slice(2);
const unknown = flags.filter((f) => f !== "--yes" && f !== "--offline");
if (unknown.length) throw new Error(`unknown option ${unknown.join(" ")}`);
if (flags.includes("--offline")) await offline();
else await online(flags.includes("--yes"));

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed || results.length === 0 ? 1 : 0);
