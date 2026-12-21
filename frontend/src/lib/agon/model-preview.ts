/// Direct model inference sold by Agon (R2 group 4), as an ISOLATED, NON-PAYING PREVIEW.
///
/// No backend for provider inference exists yet (README "Provider and billing
/// requirements"). Everything here is a typed fixture: the model names, providers,
/// rates, data terms and policies are fictional and come from the R2 design. Nothing
/// in this file calls a provider, moves money or reads a balance. The production page
/// shows an honest "not available yet" state unless NEXT_PUBLIC_AGON_MODEL_PREVIEW=on.
///
/// The missing backend contract this preview stands in for is written down in
/// MODEL_CONTRACT_GAPS below and in the private review bundle.

/// Money in micro test credits (1 credit = 1,000,000 micro), so arithmetic is exact.
export type Micro = number;
export const MICRO = 1_000_000;

export type ModelPreviewFlag = "on" | "off";
export function modelPreviewEnabled(setting: string | undefined): boolean {
  return (setting ?? "").trim() === "on";
}

export type ProviderOffer = {
  id: string;
  name: string;
  /// Exact model version served. Two offers are only comparable on the same version.
  modelVersion: string;
  status: "available" | "offline";
  inputPer1k: Micro;
  outputPer1k: Micro;
  region: string;
  retention: string;
  trainingUse: string;
  rateVersion: string;
};

export type ModelEntry = {
  id: string;
  name: string;
  creator: string;
  kind: "Text" | "Images";
  purpose: string;
  status: "available" | "unavailable";
  offers: ProviderOffer[];
};

export const FEE_PER_REPLY: Micro = 5_000; // 0.005, an illustrative Agon fee per reply

export const MODEL_FIXTURES: readonly ModelEntry[] = [
  {
    id: "quill-small", name: "Quill Small", creator: "Quill Labs (example)", kind: "Text", purpose: "Writing and editing short text", status: "available",
    offers: [
      { id: "north", name: "North Studio", modelVersion: "quill-small-2026-10", status: "available", inputPer1k: 50_000, outputPer1k: 150_000, region: "EU (example)", retention: "Deleted after 30 days (example)", trainingUse: "Not used for training (example)", rateVersion: "north-r3 (example)" },
      { id: "lake", name: "Lake Compute", modelVersion: "quill-small-2026-10", status: "available", inputPer1k: 40_000, outputPer1k: 120_000, region: "US (example)", retention: "Kept for 7 days for abuse checks (example)", trainingUse: "Not used for training (example)", rateVersion: "lake-r1 (example)" },
    ],
  },
  { id: "quill-large", name: "Quill Large", creator: "Quill Labs (example)", kind: "Text", purpose: "Long documents", status: "unavailable", offers: [] },
  { id: "frame-one", name: "Frame One", creator: "Frame (example)", kind: "Images", purpose: "Images", status: "unavailable", offers: [] },
];

export const EXAMPLE_PROMPT = "Rewrite this bakery description in a friendly tone. Mention that we open at 7 am and deliver fresh bread every day.";
export const EXAMPLE_INPUT_TOKENS = 200;
export const EXAMPLE_BALANCE: Micro = 4_000_000; // 4.000 test credits, fixture only
export const REPLY_LIMITS = [150, 300, 600] as const;

/// Charge for a token count at a per-1,000 rate, rounded up to the micro credit.
export function tokenCharge(tokens: number, per1k: Micro): Micro {
  if (!Number.isInteger(tokens) || tokens < 0) throw new Error("tokens must be a whole number");
  return Math.ceil((tokens * per1k) / 1000);
}

export type ModelQuote = {
  quoteId: string;
  modelId: string;
  modelVersion: string;
  providerId: string;
  rateVersion: string;
  inputTokens: number;
  replyLimit: number;
  input: Micro;
  maxReply: Micro;
  fee: Micro;
  maximum: Micro;
  currency: "test credits";
  expiresAtMs: number;
  /// Fingerprint of the normalised request. Any change to text, model, provider or
  /// limit makes a different key, so an old quote can never pay for a new request.
  requestKey: string;
};

export function normaliseRequest(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function requestKey(parts: { text: string; modelVersion: string; providerId: string; replyLimit: number }): string {
  const raw = `${parts.modelVersion}|${parts.providerId}|${parts.replyLimit}|${normaliseRequest(parts.text)}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const QUOTE_TTL_MS = 10 * 60 * 1000;

export function quoteFor(model: ModelEntry, offer: ProviderOffer, text: string, inputTokens: number, replyLimit: number, nowMs: number): ModelQuote {
  if (offer.status !== "available") throw new Error("offer unavailable");
  if (!model.offers.includes(offer)) throw new Error("offer belongs to another model");
  const input = tokenCharge(inputTokens, offer.inputPer1k);
  const maxReply = tokenCharge(replyLimit, offer.outputPer1k);
  const key = requestKey({ text, modelVersion: offer.modelVersion, providerId: offer.id, replyLimit });
  return {
    quoteId: `example-${key}`, modelId: model.id, modelVersion: offer.modelVersion, providerId: offer.id, rateVersion: offer.rateVersion,
    inputTokens, replyLimit, input, maxReply, fee: FEE_PER_REPLY, maximum: input + maxReply + FEE_PER_REPLY,
    currency: "test credits", expiresAtMs: nowMs + QUOTE_TTL_MS, requestKey: key,
  };
}

export type QuoteCheck = "ok" | "expired" | "changed" | "over_balance";

/// Whether a quote may still be confirmed. Never "ok" for a changed request or an old price.
export function checkQuote(q: ModelQuote, current: { text: string; providerId: string; replyLimit: number; modelVersion: string }, balance: Micro, nowMs: number): QuoteCheck {
  if (requestKey(current) !== q.requestKey) return "changed";
  if (nowMs >= q.expiresAtMs) return "expired";
  if (q.maximum > balance) return "over_balance";
  return "ok";
}

export type UsageReceipt = {
  outcome: "complete" | "partial";
  input: Micro;
  reply: Micro;
  replyTokens: number;
  fee: Micro;
  feeWaived: boolean;
  charged: Micro;
  limit: Micro;
  unused: Micro;
};

/// Reconcile actual usage against the quote. The charge can never exceed the maximum.
/// A partial reply with a waived fee is an ILLUSTRATIVE policy that still needs approval.
export function reconcile(q: ModelQuote, replyTokens: number, outcome: "complete" | "partial", offer: ProviderOffer): UsageReceipt {
  const tokens = Math.min(replyTokens, q.replyLimit);
  const reply = tokenCharge(tokens, offer.outputPer1k);
  const feeWaived = outcome === "partial";
  const fee = feeWaived ? 0 : q.fee;
  const charged = Math.min(q.input + reply + fee, q.maximum);
  return { outcome, input: q.input, reply, replyTokens: tokens, fee, feeWaived, charged, limit: q.maximum, unused: q.maximum - charged };
}

/// Show server precision: at least three decimals, more only when the value needs them.
export function formatCredits(micro: Micro): string {
  const whole = Math.floor(micro / MICRO);
  let frac = String(micro % MICRO).padStart(6, "0");
  frac = frac.replace(/0+$/, "");
  if (frac.length < 3) frac = frac.padEnd(3, "0");
  return `${whole}.${frac}`;
}

export function ratePer1k(micro: Micro): string {
  return formatCredits(micro);
}

/// The states a reviewer can open directly in the preview (Figma register keys).
export const MODEL_STATES = ["models", "providers", "north", "lake", "compose", "quote", "running", "answer", "usage", "limit", "stale", "interrupted", "partial", "unavailable", "authmodel"] as const;
export type ModelState = (typeof MODEL_STATES)[number];
export function parseModelState(value: string | null | undefined): ModelState {
  return (MODEL_STATES as readonly string[]).includes(value ?? "") ? (value as ModelState) : "models";
}

export const EXAMPLE_REPLY = "Fresh bread, every morning. Come by from 7 am, or let us bring warm loaves to your door every day. Baked tonight, on your table by breakfast.";
export const EXAMPLE_PARTIAL = "Fresh bread, every morning. Come by from 7 am…";

/// What a live version needs from the backend before it may take payment.
export const MODEL_CONTRACT_GAPS = [
  "Provider offer catalog: creator, exact model version, provider, region, permitted use, retention, training use, pricing source, rate version and expiry, served only for offers Agon may resell.",
  "Server-side provider adapters holding credentials, tokenizer or guaranteed bound, output limit and billable units.",
  "POST quote bound to buyer, provider, model version, normalised request, unit counts, reply limit, price version, fee, currency, expiry and hard ceiling.",
  "Idempotent POST run that persists the authorised request before dispatch and refuses a changed, expired or over-balance quote.",
  "Usage reconciliation: provider usage, amount debited and unused authorisation; interruption stays unknown until reconciled.",
  "Approved commercial terms: fee model (per-reply fee or inclusive rate), partial-reply policy, refunds and provider failure terms.",
] as const;
