import { agonCall } from "./stage";

/// The Models page's calls to /agon/models. A refusal is an answer ({ ok: false, code });
/// a transport problem arrives as StageApiError.
export type ModelOffer = {
  available: boolean; reason: "off" | "rate_expired" | null; model: string; name: string; creator: string; provider: string; region: string; retention: string; training: string;
  inputPerM: string; outputPerM: string; fee: string; rateVersion: string; replyLimits: number[];
};
export type ModelRequestState = "quoted" | "expired" | "reserved" | "running" | "answered" | "charging" | "charged" | "not_charged";
export type ModelReceipt = {
  inputTokens: number; outputTokens: number; input: string; reply: string; fee: string; coveredByAgon: string; charged: string; unused: string; txUrl: string | null;
};
export type ModelRequestView = {
  id: string; state: ModelRequestState; reason: string | null; model: string; name: string; provider: string | null; replyLimit: number; maximum: string; expiresAt: string;
  lines: { input: string; reply: string; fee: string }; reply: string | null; stoppedAtLimit: boolean;
  warning: { message: string; found: { kind: string; label: string; excerpt: string }[] } | null;
  receipt: ModelReceipt | null; createdAt: string;
};
export type ModelAnswer = { ok: true; request: ModelRequestView } | { ok: false; code: string };

const one = (id: string) => `/agon/models/requests/${encodeURIComponent(id)}`;
export const getOffer = () => agonCall<ModelOffer>("/agon/models");
export const createQuote = (i: { model: string; text: string; replyLimit: number }) => agonCall<ModelAnswer>("/agon/models/quotes", { body: i, timeoutMs: 30_000 });
/// The first run also makes the agent wallet, which takes a while.
export const confirmRequest = (id: string) => agonCall<ModelAnswer>(`${one(id)}/confirm`, { body: {}, timeoutMs: 60_000 });
export const getRequest = (id: string) => agonCall<{ request: ModelRequestView }>(one(id));
export const listRequests = () => agonCall<{ requests: ModelRequestView[] }>("/agon/models/requests");
