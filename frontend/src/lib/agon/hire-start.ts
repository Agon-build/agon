import { isPaused } from "./agents-layout.ts";
import { assessX402Readiness } from "./call-intent.ts";
import { presentListing } from "./catalog.ts";
import { amount } from "./explore-r2.ts";
import { briefFor } from "./home-r2.ts";
import { fileBlock } from "./proof-view.ts";
import { hasNamedInputs } from "./route-view.ts";
import type { AgonListing } from "./types.ts";
import { verifyManifestAnchor } from "./verify.ts";

/// The first screen of a hire when the person picked the agent on its page.
export type HireStart =
  | { state: "loading" | "missing" | "failed" }
  | { state: "ready"; name: string; description: string | null; price: string | null; testnet: boolean; blocked: string | null; example: string | null };

export const TASK_MIN = 8;
export const TASK_MAX = 300;

/// A question each of Agon's own agents can answer, for someone who does not know what to ask.
const BLOCK_QUESTION = "How many transactions are in block 76102336?";
const EXAMPLES: Readonly<Record<string, string>> = {
  "/agon/agents/research/ledger": BLOCK_QUESTION,
  "/agon/agents/research/compass": BLOCK_QUESTION,
  ...(briefFor("quotes") ? { "/agon/agents/business/quotes": briefFor("quotes")!.example } : {}),
};

/// Only Agon's own agents have one: nobody else's address can borrow it.
export function exampleFor(listing: AgonListing): string | null {
  if (!listing.firstParty) return null;
  try {
    const path = new URL(listing.endpointQa.endpointUrl ?? "").pathname.replace(/\/+$/, "");
    return Object.hasOwn(EXAMPLES, path) ? EXAMPLES[path]! : null;
  } catch { return null; }
}

/// The agent as the start screen shows it. The service file may arrive apart from the listing;
/// when it could not be read, only what the listing itself says can block the hire.
export function hireStart(listing: AgonListing, body: unknown): HireStart {
  const service = presentListing({ ...listing, manifest: { ...listing.manifest, body } });
  const paused = isPaused(listing) || Boolean(listing.risk.quarantineReason);
  const readiness = assessX402Readiness(listing);
  const changed = fileBlock(verifyManifestAnchor(listing.manifest.hash, body ?? undefined).state);
  const blocked = paused ? "Hiring is paused for now."
    : !readiness.eligible ? readiness.reason
    : changed ? changed
    : body !== undefined && !hasNamedInputs(body) ? "This listing needs an update before Agon can hire it."
    : null;
  return {
    state: "ready", name: service.name, description: service.hasIndexedManifest ? service.description : null,
    price: amount(service.amountUSDC), testnet: String(listing.chainId) !== "5042", blocked, example: exampleFor(listing),
  };
}

/// What is wrong with a task before it is sent; null when it can go.
export function taskProblem(task: string): string | null {
  const length = task.trim().length;
  if (length === 0) return "Describe your task.";
  if (length < TASK_MIN) return "Add a little more detail.";
  return length > TASK_MAX ? `Keep it to ${TASK_MAX} characters.` : null;
}
