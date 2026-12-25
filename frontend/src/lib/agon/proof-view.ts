import { categoryById } from "./catalog.ts";
import type { AgonListing, VerificationStatus } from "./types.ts";
import type { ManifestProof } from "./verify.ts";

/// What the Technical details part of an agent page says. "Fingerprint" is the hash of the service file.

export type FileState = "checking" | ManifestProof["state"];
export type FileNotice = { tone: "ok" | "waiting" | "attention" | "error"; title: string; body: string };

/// A file that could not be read says so. It is never reported as changed or as matching.
export function fileNotice(state: FileState): FileNotice {
  switch (state) {
    case "checking":
      return { tone: "waiting", title: "Checking the service file", body: "Comparing it with the public record." };
    case "match":
      return { tone: "ok", title: "Service file unchanged", body: "It matches the public record." };
    case "mismatch":
      return { tone: "error", title: "Service file changed", body: "It no longer matches the public record." };
    case "invalid":
      return { tone: "error", title: "Service file not valid", body: "It could not be compared with the public record." };
    case "unavailable":
      return { tone: "attention", title: "Service file not checked", body: "The file did not load. Try again later." };
  }
}

/// Why a service file stops a hire. A file that did not load is not a reason by itself.
export function fileBlock(state: FileState): string | null {
  if (state === "mismatch") return "Its service file changed after it was recorded.";
  return state === "invalid" ? "Its service file is not valid." : null;
}

const CHECKS: Record<Exclude<VerificationStatus, "Verified">, string> = {
  Pending: "In progress",
  Unverified: "Not Verified yet",
  Expired: "Expired",
  Suspended: "Suspended",
  Revoked: "Withdrawn",
};

/// What Agon verified: the version and category it covers, or why there is none.
export function checkedLine(listing: AgonListing): string {
  const { status, scope } = listing.verification;
  return status === "Verified" ? `Version ${scope.version}, ${categoryById(scope.category).label}` : CHECKS[status];
}

export function recordLine(listing: AgonListing): string {
  const block = listing.provenance.sourceBlockNumber;
  return `Block ${/^\d+$/.test(block) ? block.replace(/\B(?=(\d{3})+$)/g, ",") : block}, entry ${listing.provenance.sourceLogIndex}`;
}

/// The provider writes this address, so only a plain https link is opened.
export function fileHref(uri: string): string | null {
  try {
    const url = new URL(uri);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/// Why a listing is held. The reasons are the ones the server records (store/projector.ts).
export function heldLine(reason: string): string {
  switch (reason) {
    case "missing_validated_version":
      return "Its record is still being checked. Try again shortly.";
    case "version_mismatch":
      return "Its latest version does not match its record.";
    case "manifest_hash_mismatch":
      return "Its service file no longer matches its record.";
    case "provider_mismatch":
      return "Its owner changed before its record was confirmed.";
    default:
      return "Its record could not be confirmed. Choose another agent for now.";
  }
}
