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

export type MoneyMethod = { id: "bank" | "card" | "crypto"; title: string; detail: string; ready: boolean };

/// The ways to add money: bank, then card, with a crypto wallet as the optional way below them
/// (owner, 2026-12-26). Bank and card wait for a payment partner. Until then an email account on test
/// money can practise them: the money that moves is the test money Agon gave its sign-in wallet, so
/// no bank or card is ever asked for.
export function depositMethods(path: ReturnType<typeof fundingPath>, testnet: boolean): MoneyMethod[] {
  const { detail, ready } = practice(path, testnet);
  return [
    { id: "bank", title: "Bank transfer", detail, ready },
    { id: "card", title: "Card", detail, ready },
    { id: "crypto", title: "Crypto wallet", detail: "Send it from a wallet you own", ready: true },
  ];
}

/// The ways to take money out, in the same order. A practice withdrawal really leaves the agent
/// wallet: it goes back to the sign-in wallet the starter test money came from.
export function withdrawMethods(path: ReturnType<typeof fundingPath>, testnet: boolean): MoneyMethod[] {
  return [
    { id: "bank", title: "Bank account", ...practice(path, testnet) },
    { id: "crypto", title: "Crypto wallet", detail: "Send it to a wallet you own", ready: true },
  ];
}

function practice(path: ReturnType<typeof fundingPath>, testnet: boolean): { detail: string; ready: boolean } {
  const ready = testnet && path === "circle";
  return { detail: ready ? "Practice with test money" : "Not available yet", ready };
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
