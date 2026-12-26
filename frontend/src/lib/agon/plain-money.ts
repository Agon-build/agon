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
/// `starter`: the account's own sign-in wallet, where a practice bank withdrawal of test money goes.
const AMOUNT_ROWS = new Set(["Price", "Agon routing fee", "Total", "Amount"]);
export function approvalRows(rows: { label: string; value: string }[], action: string, testnet: boolean, starter: string | null = null): { label: string; value: string }[] {
  const practice = toStarter(rows, action, testnet, starter);
  return rows
    .filter((r) => r.label !== "Network" || (action === "withdraw" && !practice))
    .map((r) => (practice && r.label === "To" ? { ...r, value: "Your starter money" } : r))
    .map((r) => (AMOUNT_ROWS.has(r.label) ? { ...r, value: plainMoney(r.value, testnet ? "test" : "real") } : r));
}

/// Whether an approval sends test money back to the account's own sign-in wallet.
export const toStarter = (rows: { label: string; value: string }[], action: string, testnet: boolean, starter: string | null): boolean =>
  action === "withdraw" && testnet && starter !== null && rows.some((r) => r.label === "To" && r.value.toLowerCase() === starter.toLowerCase());
