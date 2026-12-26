import { formatUsdc } from "../payments/bargain.ts";
import { DOLLARS, exactLine, money, moneyLines, type Rate } from "./currency.ts";

/// Money as a message writes it: in the currency the person picked in the app, by the site's own rules.
/// Payments stay in dollars, so where money leaves the message also gives the exact dollars and the rate.
export type MessageMoney = {
  converted: boolean;
  /** "₦73.27" for base units, or for a dollar figure already written as "0.0525". */
  show(amount: bigint | string): string;
  /** A price, a fee and their total, which still add up once converted. */
  sum(parts: bigint[], total: bigint): { parts: string[]; total: string };
  /** "You pay exactly $0.0525. $1 is ₦1,395.70, rate of 25 Dec.", or null when the message is in dollars. */
  exact(lead: string, amount: bigint | string): string | null;
  /** A line written elsewhere with "0.0085 USDC" in it. */
  inText(text: string): string;
  /** Adds the credit the rate source asks for, when the text shows a converted figure. */
  credited(text: string): string;
};

export const RATE_CREDIT = "Rates by exchangerate-api.com.";

export function messageMoney(rate: Rate): MessageMoney {
  const converted = rate.currency !== "USD";
  const written = new Set<string>();
  const usd = (amount: bigint | string) => (typeof amount === "bigint" ? formatUsdc(amount) : amount);
  const show = (amount: bigint | string) => {
    if (!converted) return `$${usd(amount)}`;
    const text = money(usd(amount), rate);
    written.add(text);
    return text;
  };
  return {
    converted,
    show,
    sum: (parts, total) => {
      if (!converted) return { parts: parts.map(show), total: show(total) };
      const lines = moneyLines(parts.map(usd), usd(total), rate);
      for (const text of [...lines.parts, lines.total]) written.add(text);
      return lines;
    },
    exact: (lead, amount) => exactLine(lead, usd(amount), rate),
    inText: (text) => text.replace(/\$?(\d+(?:\.\d+)?) USDC\b/g, (_m, v: string) => show(v)),
    credited: (text) => ([...written].some((w) => text.includes(w)) ? `${text}${text.includes("\n") ? "\n" : " "}${RATE_CREDIT}` : text),
  };
}

export const inUsDollars = (): MessageMoney => messageMoney(DOLLARS);
