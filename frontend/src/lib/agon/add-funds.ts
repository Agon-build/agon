/// Most USDC one Add funds transfer may move.
export const ADD_FUNDS_MAX = 1_000_000_000n; // 1,000 USDC

/// A positive USDC amount with at most six decimals, up to the per-transfer ceiling.
export function parseAmount(input: string): bigint | null {
  const v = input.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(v)) return null;
  const [whole, frac = ""] = v.split(".");
  const atomic = BigInt(whole!) * 1_000_000n + BigInt(frac.padEnd(6, "0"));
  return atomic > 0n && atomic <= ADD_FUNDS_MAX ? atomic : null;
}

export type DepositMethod = { id: "card" | "bank" | "crypto"; title: string; detail: string; ready: boolean };

/// The ways to add money, card and bank first (owner, 2026-12-23). Card and bank wait for a payment
/// partner. Until then an email account on test money can practise them: the money that moves is the
/// test money Agon gave its sign-in wallet, so no card or bank is ever asked for.
export function depositMethods(path: ReturnType<typeof fundingPath>, testnet: boolean): DepositMethod[] {
  const practice = testnet && path === "circle";
  const soon = "Not available yet";
  return [
    { id: "card", title: "Card", detail: practice ? "Practice with test money" : soon, ready: practice },
    { id: "bank", title: "Bank transfer", detail: practice ? "Practice with test money" : soon, ready: practice },
    { id: "crypto", title: "Crypto wallet", detail: "Send it from a wallet you own", ready: true },
  ];
}

/// How this account can add funds: sign in the browser wallet, confirm a
/// transfer from its Circle wallet, or just copy the address. Browser wallets
/// are set up for Arc Testnet only.
export function fundingPath(kind: "wagmi" | "circle" | undefined, testnet: boolean): "wallet" | "circle" | "address-only" {
  // A browser wallet sends on either Arc network in one tap.
  if (kind === "wagmi") return "wallet";
  // An email sign-in wallet lives on Arc Testnet only, so it can never fund a mainnet wallet.
  if (kind === "circle" && testnet) return "circle";
  return "address-only";
}
