import type { ExploreIconName } from "../../components/r2/ExploreIcons.tsx";
import type { JobOutcome } from "../notifications.ts";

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

type NoticeLook = { icon: ExploreIconName; tone: "action" | "evidence" | "ok" | "attention" | "waiting" | "error" };
const OUTCOME_LOOK: Record<JobOutcome, NoticeLook> = {
  answered: { icon: "check", tone: "ok" },
  watching: { icon: "chart", tone: "evidence" },
  refunded: { icon: "receipt", tone: "ok" },
  not_charged: { icon: "receipt", tone: "waiting" },
  not_delivered: { icon: "flag", tone: "error" },
};

/// The icon and colour of a row. A finished job with no known outcome stays neutral.
export function noticeLook(kind: string, severity?: string | null, outcome?: string | null): NoticeLook {
  if (severity === "critical") return { icon: "flag", tone: "error" };
  if (severity === "warning" || kind === "arena_review_escalation" || kind === "agon_service_lifecycle") return { icon: "flag", tone: "attention" };
  if (outcome && Object.hasOwn(OUTCOME_LOOK, outcome)) return OUTCOME_LOOK[outcome as JobOutcome];
  if (kind === "agon_support") return { icon: "book", tone: "action" };
  if (kind === "agon_delivery") return { icon: "receipt", tone: "evidence" };
  if (kind === "agon_resolution_watch") return { icon: "chart", tone: "evidence" };
  return { icon: "sparkle", tone: "waiting" };
}
