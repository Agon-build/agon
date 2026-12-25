import type { SupportMessage } from "./support";

/// Words for the support team's own screens.
export const TICKET_STATUSES = [["open", "Open"], ["in_progress", "In progress"], ["waiting_user", "Waiting for customer"], ["resolved", "Solved"], ["closed", "Closed"]] as const;
export const TICKET_FILTERS = [["all", "All"], ...TICKET_STATUSES.slice(0, 4)] as const;
export const TICKET_PRIORITIES = [["low", "Low"], ["normal", "Normal"], ["high", "High"], ["urgent", "Urgent"]] as const;
export const STAFF_ROLES = [["support", "Support"], ["technical", "Technical support"]] as const;

const words = (code: string) => { const t = code.replace(/_/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const find = (list: readonly (readonly [string, string])[], code: string) => list.find(([id]) => id === code)?.[1];

export const ticketStatus = (code: string): string => (code === "ai_triage" ? "With the Agon guide" : find(TICKET_STATUSES, code) ?? words(code));
export const staffRole = (code: string): string => find(STAFF_ROLES, code) ?? words(code);
export const isOpenTicket = (status: string): boolean => status !== "resolved" && status !== "closed";

/// Who wrote a message, as the team sees it.
export function staffAuthor(m: Pick<SupportMessage, "authorType" | "authorName" | "visibility">): string {
  const who = m.authorType === "assistant" ? "Agon guide" : m.authorName;
  return m.visibility === "internal" ? `${who}, internal note` : who;
}

/// A reply being written belongs to one ticket, so it can never be sent to another.
export type Draft = { text: string; internal: boolean };
export const EMPTY_DRAFT: Draft = { text: "", internal: false };
export const draftFor = (drafts: Record<string, Draft>, ticketId: string): Draft => drafts[ticketId] ?? EMPTY_DRAFT;
