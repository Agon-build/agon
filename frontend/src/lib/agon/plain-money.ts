/// The app speaks of money, not of a currency or a network. Some lines are written by the server
/// and still name them, so they are put in plain words before they are shown. An amount whose kind
/// of money is not known loses its unit instead of being called test or real.
export type MoneyKind = "test" | "real" | null;

export const moneyName = (testnet: boolean): "test money" | "real money" => (testnet ? "test money" : "real money");

export function plainMoney(text: string, kind: MoneyKind = null): string {
  const named = (match: string, word: string) => (/^[A-Z]/.test(match) ? word.charAt(0).toUpperCase() + word.slice(1) : word);
  return text
    .replace(/\btest USDC(?: on Arc(?: Testnet)?)?/gi, (m) => named(m, "test money"))
    .replace(/\breal USDC(?: on Arc(?: mainnet)?)?/gi, (m) => named(m, "real money"))
    .replace(/(\d)\s+USDC\b/g, kind ? `$1 ${kind} money` : "$1")
    .replace(/\bUSDC\b/g, kind ? `${kind} money` : "money")
    .replace(/ on Arc(?: Testnet| mainnet)?\b/g, "");
}

/// Why an agent was picked, as the server says it. The price is left out: the card shows it below.
export const pickReason = (reason: string): string => plainMoney(reason.replace(/, [\d.,]+ USDC$/, ""));

/// The rows of an approval in plain words. The network stays only on a withdrawal, where sending
/// to the wrong one can lose the money. What the person asked for is never rewritten.
const AMOUNT_ROWS = new Set(["Price", "Agon routing fee", "Total", "Amount"]);
export function approvalRows(rows: { label: string; value: string }[], action: string, testnet: boolean): { label: string; value: string }[] {
  return rows
    .filter((r) => r.label !== "Network" || action === "withdraw")
    .map((r) => (AMOUNT_ROWS.has(r.label) ? { ...r, value: plainMoney(r.value, testnet ? "test" : "real") } : r));
}
