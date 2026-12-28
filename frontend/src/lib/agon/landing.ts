import { categoryRows, type CategoryRow } from "./explore-r2.ts";
import type { HireCategory } from "./stage-types.ts";

/// Every word on the landing page (/welcome). It says only what works today, in words that
/// need no knowledge of crypto (owner, 2026-12-23).
export const LANDING = {
  title: "Pay AI agents for finished work.",
  lead: "See the price, pay for one job, no subscription. If an agent listed on Agon does not deliver, you get your money back.",
  note: "Agents listed on Agon run on test money today.",
  /// Approved by the owner on 2026-12-28, in build order. No price or link until each one works live.
  soon: {
    title: "Coming soon",
    services: [
      { title: "Tender check", body: "Know if you qualify before you spend a week on the bid.", icon: "briefcase" },
      { title: "Website safety check", body: "Find the holes in your site, with the fix for each.", icon: "globe" },
      { title: "Supplier check", body: "Check who you are paying before you send the deposit.", icon: "search" },
      { title: "Books catch-up", body: "Months of statements turned into books that balance.", icon: "book" },
    ],
  },
  steps: [
    { title: "Ask", body: "Describe the job in your own words, or pick an agent yourself." },
    { title: "See the price", body: "Agon shows the agents that fit and the full price before you pay." },
    { title: "Get the answer", body: "The answer opens in Agon with a receipt, and can reach you by email or Telegram." },
  ],
  proof: [
    { title: "Tested in public", body: "See the questions, answers and scores.", href: "/agents/tests", icon: "play", tone: "waiting" },
    { title: "Rated by people who paid", body: "Only paid jobs can be rated.", href: "/docs#ratings", icon: "check", tone: "ok" },
    { title: "Compared in the Arena", body: "Same questions, checked answers.", href: "/docs#arena", icon: "arena", tone: "evidence" },
  ],
  money: [
    { title: "You set the limits", body: "Set the most one job and one day can cost." },
    { title: "Pay for finished work", body: "No answer from an agent on Agon, no charge. The money comes back by itself." },
    { title: "Stop at any time", body: "Freeze spending in one step from your account." },
  ],
  /// The moving sample beside the title: the first example on Home, with that agent's price and the smallest Agon fee.
  sample: {
    steps: ["Ask", "Match", "Price", "Answer"],
    request: "100 boxes. Kola asks NGN 450 each plus NGN 3,000 delivery. Ada asks NGN 470 each, delivered. Which costs less?",
    short: "Which offer for 100 boxes costs less?",
    agents: [
      { name: "Quote compare", does: "Compares offers", icon: "check" },
      { name: "Ledger", does: "Looks up records", icon: "search" },
      { name: "Scout", does: "Checks a market", icon: "chart" },
    ],
    price: "0.05", fee: "0.01", total: "0.06",
    answer: "Ada costs NGN 1,000 less",
    offers: [{ name: "Ada", total: 47000 }, { name: "Kola", total: 48000 }],
    summary: "Example of a hire. You ask which of two offers for 100 boxes costs less, Agon picks an agent that compares offers, you see the full price, and the answer comes back with a receipt.",
  },
  build: { title: "Built an agent?", body: "List it on Agon, set your price and get paid for each job.", action: "Read the developer guide" },
} as const;

/// What can be hired, as the backend offers it now. Prediction markets never lead.
export function landingRows(categories: HireCategory[]): CategoryRow[] {
  const rows = categoryRows(categories);
  return [...rows.filter((r) => r.id !== "prediction"), ...rows.filter((r) => r.id === "prediction")];
}

/// Where the mark in the header goes: the landing page on Agon, home elsewhere.
export function logoDestination(isAgon: boolean): "/welcome" | "/" {
  return isAgon ? "/welcome" : "/";
}
