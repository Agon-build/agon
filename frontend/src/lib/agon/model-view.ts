/// What the Models page says and shows, as tested pure functions.
import type { ModelRequestState, ModelRequestView } from "./model-api.ts";

export const MAX_CHARS = 12_000;
export const WAITING_STATES = ["reserved", "running", "answered", "charging"] as const;
const waiting = (s: ModelRequestState) => (WAITING_STATES as readonly string[]).includes(s);

export type Screen = { title: string; line: string | null; tone: "ok" | "waiting" | "attention" };

const ENDED = new Map<string, [title: string, line: string]>([
  ["declined", ["Request declined", "The model declined this request. You weren't charged."]],
  ["no_reply", ["No reply", "No reply came back. You weren't charged."]],
  ["provider_failed", ["No answer", "The model didn't answer. You weren't charged."]],
  ["interrupted", ["No answer", "The model didn't answer. You weren't charged."]],
  ["payment_setup_failed", ["Payment not set up", "We couldn't set up the payment. Nothing was sent to run."]],
  ["payment_failed", ["Not charged", "You weren't charged."]],
  ["over_daily", ["Above your limit", "Above your limit. Nothing was charged."]],
  ["over_per_hire", ["Above your limit", "Above your limit. Nothing was charged."]],
]);

export function screenFor(r: ModelRequestView): Screen {
  switch (r.state) {
    case "quoted": return { title: "Not started yet", line: "Nothing was charged.", tone: "attention" };
    case "expired": return { title: "Quote expired", line: "Nothing was charged.", tone: "attention" };
    case "reserved": case "running": return { title: "Writing your reply", line: null, tone: "waiting" };
    case "answered": case "charging": return { title: "Your reply", line: "Confirming your payment", tone: "waiting" };
    case "charged": return { title: "Your reply", line: r.reply === null ? "Agon deletes replies after 30 days." : r.stoppedAtLimit ? "Stopped at your limit" : null, tone: "ok" };
    case "not_charged": {
      const [title, line] = ENDED.get(r.reason ?? "") ?? ["Not charged", "This request ended. You weren't charged."];
      return { title: r.reply === null ? title : "Your reply", line, tone: "attention" };
    }
  }
}

const REFUSAL = new Map<string, string>([
  ["off", "Models are off right now. Nothing was charged."],
  ["testers_only", "Models are open to testers only for now."],
  ["terms_required", "Agree to the wallet terms first."],
  ["unknown_model", "This model isn't available. Nothing was charged."],
  ["rate_expired", "This model's price is out of date, so it's off sale for now."],
  ["invalid_text", "Agon can't send this text. Check it for unusual characters."],
  ["text_too_long", "Your text is too long. Shorten it and try again."],
  ["invalid_reply_limit", "Choose one of the reply lengths."],
  ["count_failed", "Agon couldn't price this just now. Try again in a moment."],
  ["not_found", "This price is no longer available. Get a new one."],
  ["expired", "This price has expired. Get a new one."],
  ["busy", "Another reply is still being written. Wait for it to finish."],
  ["frozen", "Your agent wallet is frozen. Unfreeze it in Account."],
  ["over_per_hire", "This is above your limit for one payment. Nothing was charged."],
  ["over_daily", "This is above your limit for today. Nothing was charged."],
  ["low_balance", "Your agent wallet doesn't have enough for this."],
  ["balance_unknown", "Agon couldn't read your balance. Try again in a moment."],
  ["provider_budget", "Models are fully used for today. Try again tomorrow."],
  ["uncharged_limit", "You've had 10 unfinished replies today. Try again tomorrow."],
  ["new_wallets_paused", "New agent wallets are paused for a moment. Try again soon."],
]);
export const REFUSALS: readonly string[] = [...REFUSAL.keys()];
export const refusalLine = (code: string): string => REFUSAL.get(code) ?? "That didn't work. Nothing was charged.";

/// A call that never got a proper answer. Used for reads and prices only, never for a run.
export function troubleLine(code: string): string {
  if (code === "network_unavailable") return "Agon can't be reached. Check your connection and try again.";
  if (code === "unauthorized") return "Your sign-in ended. Copy your text, then sign in again.";
  if (code === "rate_limited") return "Too many prices in a minute. Wait a moment and try again.";
  return "Agon couldn't do that just now. Try again in a moment.";
}

export function textProblem(text: string): string | null {
  if (text.trim() === "") return "Write your request first.";
  return text.length > MAX_CHARS ? `That's ${text.length.toLocaleString("en-GB")} characters. The most is ${MAX_CHARS.toLocaleString("en-GB")}.` : null;
}

export type Step = "offer" | "write" | "terms" | "review" | "funds";
/// The step in the address. Steps that show a price need one in this page's memory.
export function stepFrom(value: string | null | undefined, priced: boolean): Step {
  if (value === "review" || value === "funds") return priced ? value : "write";
  return value === "write" || value === "terms" ? value : "offer";
}

export function quoteExpired(q: Pick<ModelRequestView, "expiresAt">, nowMs: number): boolean {
  return !(nowMs < Date.parse(q.expiresAt));
}

/// How long until the page asks again, or null once nothing more will change. A request still
/// "quoted" is asked about too: its run may have been sent and the answer lost.
export function pollDelay(state: ModelRequestState, elapsedMs: number): number | null {
  return !waiting(state) && state !== "quoted" ? null : elapsedMs < 120_000 ? 2_000 : 10_000;
}
