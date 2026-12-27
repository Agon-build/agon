import type { Tone } from "./explore-r2.ts";
import type { ShopShelfService } from "./shop-shelf.ts";
import type { HireCategory, HireCategoryId } from "./stage-types.ts";

/// R2 Home (frames home 41:1093, home768 41:5394, home1440 41:1243). A row either fills the
/// request box or opens a page. A shop service shows only while it takes orders.
export type HomeIcon = "search" | "photo" | "model" | "chart" | "receipt" | "globe" | "news" | "pen" | "code" | "briefcase" | "sparkle";
export type HomeTask = { key: string; title: string; detail: string; icon: HomeIcon; tone: Tone; fill?: string; href?: string };
export type HomeShortcut = { key: string; title: string; icon: HomeIcon; tone: Tone; href?: string; category?: HireCategoryId };

/// A task with its own request screen, opened at /?task=<key> (frame brief 41:1658).
export type Brief = { title: string; lead: string; example: string };
const BRIEFS: Record<string, Brief> = {
  quotes: {
    title: "Compare two quotes",
    lead: "Include the amount, quantity and any extra costs for each offer.",
    example: "100 boxes. Kola asks NGN 450 each plus NGN 3,000 delivery. Ada asks NGN 470 each, delivered. Which costs less?",
  },
};
export const briefFor = (key: string | null | undefined): Brief | null => (key && Object.hasOwn(BRIEFS, key) ? BRIEFS[key]! : null);

const isOpen = (services: ShopShelfService[], key: string) => services.some((s) => s.key === key && s.orderable && s.price !== null);

/// What GET /agon/app/examples returns: a request an agent can take now, paid in test money.
export type HomeExample = { id: string; request: string };

/// Only tasks something can take now: an example the server offers, or a shop service that is open.
export function homeTasks(services: ShopShelfService[], examples: HomeExample[]): HomeTask[] {
  const block = examples.find((e) => e.id === "arc-block" && e.request.trim());
  return [
    ...(examples.some((e) => e.id === "quotes") ? [{ key: "quotes", title: "Compare two quotes", detail: "Find the better deal with delivery", icon: "search", tone: "evidence", href: "/?task=quotes" } as const] : []),
    ...(isOpen(services, "product-photos") ? [{ key: "photos", title: "Make product photos", detail: "Start with a phone picture", icon: "photo", tone: "attention", href: "/shop/order/product-photos" } as const] : []),
    ...(block ? [{ key: "block", title: "Look up a public record", detail: "Count the transactions in one block", icon: "chart", tone: "ok", fill: block.request } as const] : []),
  ].slice(0, 2);
}

const CATEGORY: Record<string, { title: string; icon: HomeIcon; tone: Tone }> = {
  research: { title: "Research", icon: "search", tone: "evidence" },
  market_data: { title: "Market data", icon: "chart", tone: "ok" },
  social: { title: "News", icon: "news", tone: "action" },
  creative: { title: "Creative", icon: "pen", tone: "attention" },
  developer: { title: "Developer", icon: "code", tone: "waiting" },
  business: { title: "Business", icon: "briefcase", tone: "attention" },
};

/// The four shortcuts wide screens show: the drawn ones that work today, then other categories.
/// `models`: whether AI model replies are open; while they are off nothing points at them.
export function homeShortcuts(categories: HireCategory[], services: ShopShelfService[], models: boolean): HomeShortcut[] {
  const category = (id: string): HomeShortcut[] => CATEGORY[id] && categories.some((c) => c.id === id)
    ? [{ key: id, ...CATEGORY[id]!, category: id as HireCategoryId }] : [];
  return [
    ...category("research"),
    ...(isOpen(services, "product-photos") ? [{ key: "photos", title: "Product photos", icon: "photo", tone: "attention", href: "/shop/order/product-photos" } as const] : []),
    ...(models ? [{ key: "models", title: "Use a model", icon: "model", tone: "action", href: "/models" } as const] : []),
    ...(isOpen(services, "books") ? [{ key: "books", title: "Bookkeeping", icon: "receipt", tone: "ok", href: "/shop/order/books" } as const] : []),
    ...Object.keys(CATEGORY).filter((id) => id !== "research").flatMap(category),
  ].slice(0, 4);
}

/// "Today", "Yesterday" or "21 Dec", by the reader's own calendar.
export function dayOf(iso: string, now: Date = new Date()): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}
