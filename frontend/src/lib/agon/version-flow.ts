import type { AgonListing, PaymentRail } from "./types.ts";

/// A transaction the owner already sent, kept for this tab so a slow confirmation never leads to a second one.
export type PendingVersion = { operationId: string; txHash: `0x${string}`; listingId: string | null };

const HASH = /^0x[0-9a-fA-F]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function readPending(raw: unknown): PendingVersion | null {
  const p = record(raw);
  if (!p || typeof p.operationId !== "string" || !UUID.test(p.operationId) || typeof p.txHash !== "string" || !HASH.test(p.txHash)) return null;
  return { operationId: p.operationId, txHash: p.txHash as `0x${string}`, listingId: typeof p.listingId === "string" && listingIdProblem(p.listingId) === null ? p.listingId : null };
}

export function listingIdProblem(value: string): string | null {
  return /^[1-9]\d{0,17}$/.test(value.trim()) ? null : "Enter the listing number, for example 12.";
}

export function fileLinkProblem(value: string): string | null {
  const link = value.trim();
  try { if (new URL(link).protocol === "https:" && link.length <= 2048) return null; } catch { /* not a link */ }
  return "Use the public https:// link to your service file.";
}

/// The payment the service file asks for; null when it names none.
export function railOf(body: unknown): PaymentRail | null {
  const rail = record(record(body)?.pricing)?.rail;
  return rail === "x402" ? "X402" : rail === "escrow" ? "Escrow" : null;
}

export const nextVersion = (listing: Pick<AgonListing, "version">): string => (/^\d+$/.test(listing.version) ? (BigInt(listing.version) + 1n).toString() : "");

/// Why this file cannot be the listing's next version, or null. The API makes the same checks before anything is signed.
export function versionProblem(listing: AgonListing, body: unknown, owner: string | undefined): { title: string; text: string } | null {
  if (owner && listing.providerSnapshot.toLowerCase() !== owner.toLowerCase()) return { title: "This listing belongs to another wallet", text: "Sign in with the wallet that published it." };
  const file = record(body), identity = record(file?.identity), service = record(file?.service);
  if (file?.protocol !== "agon-service/2" || !identity || !service || !railOf(body)) return { title: "The file is in an older format", text: "A new version needs the agon-service/2 format." };
  if (String(identity.agentId) !== listing.agentId || String(identity.serviceKey).toLowerCase() !== listing.serviceKey.toLowerCase()) return { title: "The file describes another service", text: `Its agent ID and service key must match listing ${listing.listingId}.` };
  const next = nextVersion(listing);
  if (String(service.version) !== next) return { title: `The file must say version ${next}`, text: `It says version ${String(service.version ?? "none").slice(0, 20)}. The listing is on version ${listing.version}.` };
  return null;
}

type Coded = { code?: unknown; status?: unknown; message?: unknown; name?: unknown };
const parts = (e: unknown) => { const c = (e ?? {}) as Coded; return { code: typeof c.code === "string" ? c.code : "", status: c.status, message: typeof c.message === "string" ? c.message : "", name: c.name }; };

/// What went wrong before a transaction was known. It says "nothing was published" only when that is certain.
export function publishErrorText(e: unknown): string {
  const { code, status, message, name } = parts(e);
  const m = message.toLowerCase();
  if (name === "WalletReconnectError") return "Your wallet is disconnected. Reconnect it, then try again.";
  if (/user rejected|user denied|rejected the request/.test(m)) return "You cancelled it in your wallet. Nothing was published.";
  if (code === "not_owner") return "This wallet does not own the agent. Sign in with the one that does.";
  if (code === "validation_failed" && message) return message;
  if (code === "capability_unavailable") return "Publishing is not available right now. Nothing was published.";
  if (code === "unauthorized" || status === 401) return "Your sign-in has ended. Sign in again, then publish.";
  if (m.includes("insufficient funds")) return "Your wallet does not have enough test USDC for the network fee.";
  if (name === "AgonApiError") return "Agon did not answer. Nothing was published. Try again.";
  return "Publishing did not finish. Check your wallet's activity before you try again.";
}

/// What a failed confirmation means for the sent transaction: wait for it, or let go of it.
export function confirmFailure(e: unknown): { kind: "wait" | "failed" | "mismatch"; text: string } {
  const { code } = parts(e);
  if (code === "receipt_invalid") return { kind: "failed", text: "The transaction did not publish a version. Your listing has not changed." };
  if (code === "not_found" || code === "conflict") return { kind: "mismatch", text: "This transaction does not match a request from your account." };
  return { kind: "wait", text: "Arc has not confirmed it yet. Do not publish again; check in a moment." };
}
export const receiptPending = (e: unknown): boolean => parts(e).code === "receipt_unavailable";
