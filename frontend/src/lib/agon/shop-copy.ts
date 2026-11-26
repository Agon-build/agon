/// Every word the shop pages show. Shop words only: never agent, wallet,
/// USDC, chain, Arc, x402, escrow or listing (the test below checks).
/// Refusals arrive from the server already in words; FALLBACK covers the rest.

export const SHOP_COPY = {
  banner: "Test money. Nothing here is real yet.",
  heldLine: "Held until you accept. Back to you if the work is not delivered or you reject it.",
  shelfEyebrow: "For your business",
  shelfTitle: "Work done, paid only when you need it",
  shelfLead: "Pick a service, approve a sample, and pay only for the work you accept.",
  priceLater: "Price set after testing",
  order: "Order",
  startTitle: "Where is your business?",
  startLead: "We show prices in your own money.",
  startButton: "Continue",
  signIn: "Sign in to order",
  balance: "Balance",
  addTestMoney: "Add test money",
  country: "Country",
  changeCountry: "Change country",
  orders: "Your orders",
  noOrders: "No orders yet. Pick a service to start.",
  briefTitle: "Tell us about your business",
  pay: "Pay",
  payAndStart: "Pay and start",
  accept: "Accept",
  askChange: "Ask for one change",
  reject: "Reject",
  sendChange: "Send change",
  sendReject: "Reject and get my money back",
  changeHint: "Say what to change in one message.",
  rejectHint: "Tell us what was wrong.",
  loading: "Loading",
  retry: "Try again",
  fallback: "Something went wrong. Nothing was charged. Try again.",
  offline: "We could not reach Agon. Check your connection and try again.",
  closed: "Ordering is not open yet. Check back soon.",
  developers: "Developers",
  ratesBy: "Rates By Exchange Rate API",
} as const;

export const BANNED_WORDS = ["agent", "agents", "wallet", "wallets", "usdc", "chain", "arc", "x402", "escrow", "listing", "listings"] as const;

export function bannedWordIn(text: string): string | null {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.find((w) => (BANNED_WORDS as readonly string[]).includes(w)) ?? null;
}

/// The server's own sentence when it sent one, else a safe one.
export function shopErrorText(serverMessage: string | null | undefined, code?: string | null): string {
  if (code === "network_unavailable") return SHOP_COPY.offline;
  if (serverMessage && !bannedWordIn(serverMessage)) return serverMessage;
  return SHOP_COPY.fallback;
}
