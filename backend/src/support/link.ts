import { createHmac, timingSafeEqual } from "node:crypto";

/// The key inside an emailed link to a support conversation. It is worked out from the ticket and
/// the server's secret, so it is never stored and can never be read back from the database.
export function supportLinkKey(secret: string, ticketId: string): string {
  return createHmac("sha256", secret).update(`agon-support-link:v1:${ticketId.toLowerCase()}`).digest("base64url");
}

export function supportLinkValid(secret: string, ticketId: string, key: string | undefined): boolean {
  if (!key) return false;
  const given = Buffer.from(key);
  const wanted = Buffer.from(supportLinkKey(secret, ticketId));
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/// The page that opens a conversation. The account that wrote it needs nothing more than its sign-in.
export function supportHref(siteUrl: string, ticketId: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/support?ticket=${encodeURIComponent(ticketId)}`;
}
