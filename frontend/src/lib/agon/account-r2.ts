import { amount, unitFor } from "./explore-r2.ts";
import { resultsLine } from "./account-layout.ts";
import { tabFromHash } from "./page-tabs.ts";
import type { StageWallet } from "./stage-types.ts";

/// R2 Account (frames me 41:2661, balance 41:2755, limits 41:3951, freeze 41:4527, fund 41:3999,
/// delivery 41:3693, listing 41:4410, access 41:3789, help 41:3837, appearance 41:1592).
/// Account is a menu; each part is its own screen, named in the address (/account#wallet).

export type AccountView = "home" | "wallet" | "limits" | "freeze" | "funds" | "outside" | "withdraw" | "deliveries" | "listings" | "access" | "help" | "appearance" | "hires";
type Screen = { title: string; subtitle: string; back: string; backLabel: string };

export const ACCOUNT_SCREENS: Record<Exclude<AccountView, "home">, Screen> = {
  wallet: { title: "Balance and limits", subtitle: "Available for agent calls", back: "", backLabel: "Back to Account" },
  limits: { title: "Spending controls", subtitle: "Changes apply to new payments.", back: "wallet", backLabel: "Back to balance" },
  freeze: { title: "Freeze spending?", subtitle: "New payments will stop.", back: "limits", backLabel: "Back to spending controls" },
  funds: { title: "Add funds", subtitle: "Check the destination and the type of money before sending.", back: "wallet", backLabel: "Back to balance" },
  outside: { title: "Outside services", subtitle: "Paid in real USDC from a separate wallet.", back: "wallet", backLabel: "Back to balance" },
  withdraw: { title: "Withdraw", subtitle: "You approve every withdrawal on the next page.", back: "wallet", backLabel: "Back to balance" },
  deliveries: { title: "Delivery preferences", subtitle: "Choose where to receive updates.", back: "", backLabel: "Back to Account" },
  listings: { title: "My listings", subtitle: "Manage what people can order.", back: "", backLabel: "Back to Account" },
  access: { title: "Connected apps", subtitle: "See which tools can use your account.", back: "", backLabel: "Back to Account" },
  help: { title: "Help and support", subtitle: "Choose a topic to find the next step.", back: "", backLabel: "Back to Account" },
  appearance: { title: "Appearance", subtitle: "Saved on this device.", back: "", backLabel: "Back to Account" },
  hires: { title: "All hires", subtitle: "Newest first, each with its receipt.", back: "/work", backLabel: "Back to My work" },
};
const IDS = Object.keys(ACCOUNT_SCREENS);

/// The screen an address opens. An unknown or empty part is the menu.
export const accountView = (hash: string): AccountView => tabFromHash(hash, IDS, "home") as AccountView;

/// Screens that work before sign-in.
export const opensSignedOut = (view: AccountView): boolean => view === "help" || view === "appearance";

export type WalletState = { kind: "loading" } | { kind: "none" } | { kind: "error" } | { kind: "ready"; wallet: StageWallet };

/// The line under "Balance and limits" on the menu. A failed load never reads as an empty wallet.
export function balanceDetail(state: WalletState): string {
  if (state.kind === "loading") return "Loading";
  if (state.kind === "none") return "Created with your first hire";
  if (state.kind === "error") return "Could not be loaded";
  const { balance, networkId, frozen } = state.wallet;
  const held = amount(balance);
  const text = held === null ? "Balance not available right now" : `${held} ${unitFor(networkId)}`;
  return frozen ? `${text}  ·  Spending frozen` : text;
}

/// The line under "Delivery preferences".
export const deliveryDetail = (d: Parameters<typeof resultsLine>[0] | null): string => (d ? resultsLine(d) : "Bell, email and Telegram");

/// "Test money" or "Real money" for the label at the top of each money screen.
export const moneyTag = (w: Pick<StageWallet, "testnet"> | null): string | undefined => (w ? (w.testnet ? "Test money" : "Real money") : undefined);
