import { sentence } from "./agon/sign-in-copy.ts";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:8082";

/// One call to the admin API. The access key stays in the page's memory and goes only in this header.
export async function adminCall<T>(token: string, path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const headers: Record<string, string> = { "x-admin-token": token };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${AUTH_URL}${path}`, { method, headers, cache: "no-store", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401) throw new AdminDenied("That key does not open this.");
  if (!res.ok) throw new Error(data.error ? sentence(data.error) : `The server answered with an error (${res.status}).`);
  return data;
}

export class AdminDenied extends Error {}

export const adminTrouble = (cause: unknown, fallback: string): string => (cause instanceof Error && cause.name !== "TypeError" ? cause.message : fallback);

export const shortCode = (code: string): string => (code.length > 16 ? `${code.slice(0, 6)}...${code.slice(-4)}` : code);

/// Machine words such as "agon_verify_listing" or "evidence_ready", for reading.
export function plainCode(code: string): string {
  const t = code.replace(/^agon_/, "").replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).replace(/[_-]+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/// How old a remembered balance is.
export function agoText(seconds: number): string {
  const [n, unit] = seconds < 60 ? [seconds, "second"] : seconds < 3600 ? [Math.round(seconds / 60), "minute"] : [Math.round(seconds / 3600), "hour"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

/// The agent's own name when its service file is loaded with the listing.
export function listingTitle(listing: { agentId: string; manifest: { body?: unknown } }): string {
  const body = listing.manifest.body;
  const name = body && typeof body === "object" && "name" in body && typeof body.name === "string" ? body.name.trim() : "";
  return name || `Agent ${listing.agentId}`;
}

export const railName = (rail: string): string => (rail === "X402" ? "Pay per use" : /escrow/i.test(rail) ? "Paid on delivery" : plainCode(rail));

/// Contract times are seconds since 1970, or already a date. "0" means not set.
export function contractTime(value: string | null): string {
  if (!value || value === "0") return "Not set";
  const d = new Date(/^\d+$/.test(value) ? Number(value) * 1000 : value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}
