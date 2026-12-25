import { hasFee } from "./route-view.ts";
import { formatUsdcAtomic, parseUsdcText } from "./stage-view.ts";

/// The four steps of a hire, as the rail above the Hire page names them.
export const HIRE_STEPS_RAIL = ["Ask", "Choose", "Pay", "Answer"] as const;

/// Which money a record uses, read from its own network id or name. An unknown network
/// returns null so the page never calls real money test money.
export function moneyLine(network: string): "Test money" | "Real money" | null {
  const n = network.trim().toLowerCase();
  if (n === "arc" || n === "arc mainnet") return "Real money";
  if (n === "arc-testnet" || n === "arc testnet") return "Test money";
  return null;
}

/// The routing fee line. A hire the person picked from an agent's page carries none.
export function feeLine(direct: boolean, fee: string, show: (usd: string) => string): string {
  if (direct) return "None, you picked it";
  return hasFee(fee) ? `${show(fee)} (5%)` : "None";
}

/// How much more the agent wallet needs for a price, exactly. Null when the price is covered
/// or either amount cannot be read.
export function shortfall(price: string, balance: string | null): string | null {
  const need = parseUsdcText(price);
  const have = balance === null ? null : parseUsdcText(balance);
  if (need === null || have === null || have >= need) return null;
  return formatUsdcAtomic(need - have);
}
