import type { ExploreIconName } from "../../components/r2/ExploreIcons.tsx";

/// How long ago a notification arrived, in words. A clock that runs behind the server reads "Just now".
export function timeAgo(iso: string, now: number): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

/// The icon and colour of a row. A finished job stays neutral: the feed does not say whether it was
/// answered or refunded, only the title does.
export function noticeLook(kind: string, severity?: string | null): { icon: ExploreIconName; tone: "evidence" | "attention" | "waiting" | "error" } {
  if (severity === "critical") return { icon: "flag", tone: "error" };
  if (severity === "warning" || kind === "arena_review_escalation" || kind === "agon_service_lifecycle") return { icon: "flag", tone: "attention" };
  if (kind === "agon_delivery") return { icon: "receipt", tone: "evidence" };
  if (kind === "agon_resolution_watch") return { icon: "chart", tone: "evidence" };
  return { icon: "sparkle", tone: "waiting" };
}
