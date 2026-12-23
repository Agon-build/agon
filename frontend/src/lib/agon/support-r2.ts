import type { SupportMessage } from "../support.ts";

export type SupportForm = { email: string; subject: string; message: string };
export const MESSAGE_LIMIT = 4000;

/// Where a conversation stands, in words, and whether it still takes replies.
export function statusView(status: string | undefined): { text: string; open: boolean } {
  switch (status) {
    case "ai_triage": return { text: "The Agon guide is answering.", open: true };
    case "open": return { text: "Your request is with the team.", open: true };
    case "in_progress": return { text: "The team is working on it.", open: true };
    case "waiting_user": return { text: "The team is waiting for your reply.", open: true };
    case "resolved": return { text: "Marked as solved. Reply to open it again.", open: true };
    case "closed": return { text: "This conversation is closed.", open: false };
    default: return { text: "", open: true };
  }
}

/// What is wrong with the form, by field. The limits match what the server accepts.
export function formProblems(f: SupportForm): Partial<Record<keyof SupportForm, string>> {
  const out: Partial<Record<keyof SupportForm, string>> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) out.email = "Enter an email address, like you@example.com.";
  if (f.subject.trim().length < 4) out.subject = "Use at least 4 characters.";
  if (f.message.trim().length < 2) out.message = "Say what happened.";
  return out;
}

/// A receipt or order number carried in the address. Anything else is dropped.
export function cleanReference(value: string | null | undefined): string | null {
  const v = value?.trim() ?? "";
  return /^[A-Za-z0-9_:-]{4,100}$/.test(v) ? v : null;
}

/// The team reads the reference at the end of the first message.
export function withReference(message: string, reference: string | null): string {
  const text = message.trim();
  if (!reference || text.includes(reference)) return text;
  const line = `\n\nReference: ${reference}`;
  return text.slice(0, MESSAGE_LIMIT - line.length) + line;
}

/// A failed call, in words. `gone` means this conversation can no longer be opened.
export type SupportTrouble = { gone: boolean; text: string };
export function supportTrouble(cause: unknown): SupportTrouble {
  const raw = cause instanceof Error ? cause.message.toLowerCase() : "";
  if (raw.includes("ticket not found")) return { gone: true, text: "This conversation can't be opened any more." };
  if (raw.startsWith("too many")) return { gone: false, text: "Too many messages. Wait an hour, then try again." };
  if (raw.includes("required")) return { gone: false, text: "Check your email address and message, then try again." };
  return { gone: false, text: "Support didn't answer. Check your connection and try again." };
}

export function authorLabel(m: Pick<SupportMessage, "authorType" | "authorName">): string {
  if (m.authorType === "user") return "You";
  if (m.authorType === "assistant") return "Agon guide";
  if (m.authorType === "staff") return `${m.authorName}, Agon team`;
  return "Agon";
}
