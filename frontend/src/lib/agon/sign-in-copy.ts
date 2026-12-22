import { friendlyError } from "../errors.ts";

/// One plain sentence for every way sign-in can fail. Server text is matched, never shown.
const KNOWN: readonly [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/please wait (\d+)s/, (m) => `Wait ${m[1]} ${m[1] === "1" ? "second" : "seconds"}, then ask for a new code.`],
  [/too many codes requested today/, "Too many codes today. Try tomorrow, or use a wallet."],
  [/too many tries; request a new code/, "Too many tries. Send a new code."],
  [/too many tries/, "Too many tries. Wait a few minutes."],
  [/wrong code/, "That code is not right. Check your latest email."],
  [/code (expired|replaced)/, "That code expired. Send a new one."],
  [/no pending verification|verify your email/, "Send a new code to continue."],
  [/code must be 6 digits|code required/, "Enter the 6 digits from your email."],
  [/valid email/, "That does not look like an email address."],
  [/not configured|disabled on this server|not enabled/, "Email sign-in is off right now. Use a wallet."],
  [/could not (send|verify) the code/, "That did not go through. Try again."],
];

const PASSKEY: Record<string, string> = {
  NotAllowedError: "Cancelled or timed out. Try again.",
  InvalidStateError: "This device already has a passkey for this account.",
};

/// The shared error lines are lower case for the old pages; the new ones use sentences.
export function sentence(text: string): string {
  const fixed = text.replace(/\busdc\b/g, "USDC").replace(/\barc\b/g, "Arc");
  return fixed.replace(/(^|[.;] )([a-z])/g, (_, lead: string, c: string) => lead + c.toUpperCase());
}

export function signInErrorText(e: unknown, fallback = "Sign-in did not go through. Try again."): string {
  if (e instanceof Error && PASSKEY[e.name]) return PASSKEY[e.name]!;
  const raw = (e instanceof Error ? e.message : String(e ?? "")).toLowerCase();
  for (const [pattern, text] of KNOWN) {
    const m = raw.match(pattern);
    if (m) return typeof text === "string" ? text : text(m);
  }
  return sentence(friendlyError(e, fallback));
}

type Action = "over_limit_hire" | "withdraw" | "unfreeze";

/// Where the approval page's Back arrow and last button go.
export function approvalHome(action: Action | null): { href: string; label: string } {
  if (action === "withdraw") return { href: "/account#wallet", label: "Go to Balance and limits" };
  if (action === "unfreeze") return { href: "/account#limits", label: "Go to Spending controls" };
  return { href: "/work", label: "Go to My work" };
}

/// The line under "Nothing has happened yet" (frame approval 41:5957).
export function approvalExpiry(action: Action, expiresAt: string): string {
  const d = new Date(expiresAt);
  const still = action === "over_limit_hire" ? "No payment yet." : action === "withdraw" ? "No money has moved." : "Still frozen.";
  return Number.isNaN(d.getTime()) ? still : `Expires at ${d.toISOString().slice(11, 16)} UTC. ${still}`;
}
