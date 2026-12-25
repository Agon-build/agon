import { inspectManifest } from "./client";
import { withFile } from "./directory-r2";
import type { AgonNetworkKey } from "./network";
import type { AgonListing } from "./types";

/// The listing with its service file attached. The catalog may not send the file, and the agent's
/// name and which test it takes are in it. A file that is slow or cannot be read leaves the listing as it came.
export async function withServiceFile(listing: AgonListing, network?: AgonNetworkKey): Promise<AgonListing> {
  if (listing.manifest.body !== undefined) return listing;
  const late = new Promise<null>((done) => window.setTimeout(() => done(null), 5_000));
  const read = await Promise.race([inspectManifest(listing.manifest.uri, network).catch(() => null), late]);
  return read?.validation.ok ? withFile(listing, { state: "ready", body: read.body }) : listing;
}
