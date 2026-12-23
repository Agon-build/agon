/// A Resolution Watch, as a person reads it: each market's state in plain words and the alerts so far.

/// `yesBps` and `outcome` speak of the first outcome; `labels` names both when they are not Yes and No.
export type WatchApiMarket = { question: string; url: string; status: string; outcome: string | null; yesBps: number | null; labels?: [string, string] | null; updatedAt: string };
export type WatchApiAlert = { kind: string; title: string; body: string; at: string };
export type WatchApi = { watchId: string; status: string; endsAt: string; markets: WatchApiMarket[]; alerts: WatchApiAlert[] };

export type WatchTone = "ok" | "attention" | "error" | "evidence" | "waiting";
export type WatchIcon = "chart" | "news" | "flag" | "check" | "book";
export type WatchMarketRow = { question: string; url: string; state: string; detail: string; tone: WatchTone; icon: WatchIcon };
export type WatchAlertRow = { title: string; body: string; when: string; tone: WatchTone; icon: WatchIcon };
export type WatchPageView = { ended: boolean; notice: { tone: WatchTone; title: string; body: string }; markets: WatchMarketRow[]; alerts: WatchAlertRow[] };

const OUTCOME: Record<string, string> = { yes: "Yes", no: "No", split: "50-50" };

function chance(bps: number | null, first = "Yes"): string {
  if (bps === null) return "";
  if (bps < 100) return `Under 1% chance of ${first}`;
  if (bps > 9900) return `Over 99% chance of ${first}`;
  return `${Math.round(bps / 100)}% chance of ${first}`;
}

/// The settled result by name: the first or second outcome's own name when the market has them.
function resultName(m: WatchApiMarket): string {
  const named = Array.isArray(m.labels) && m.labels.length === 2 ? m.labels : null;
  if (named && m.outcome === "yes") return named[0];
  if (named && m.outcome === "no") return named[1];
  return OUTCOME[m.outcome ?? ""] ?? "final";
}

export function marketRow(m: WatchApiMarket): WatchMarketRow {
  if (m.status === "settled") return { question: m.question, url: m.url, state: `Settled: ${resultName(m)}`, detail: "The result is final.", tone: "ok", icon: "check" };
  if (m.status === "disputed") return { question: m.question, url: m.url, state: "Result challenged", detail: "Someone disputed the proposed result. A second proposal follows, and a vote if that is disputed too.", tone: "error", icon: "flag" };
  if (m.status === "proposed") return { question: m.question, url: m.url, state: "Result proposed", detail: "Anyone can challenge it for about 2 hours, then it settles.", tone: "attention", icon: "news" };
  return { question: m.question, url: m.url, state: "Open", detail: chance(m.yesBps, m.labels?.[0] ?? "Yes") || "Still trading.", tone: "evidence", icon: "chart" };
}

export function whenText(iso: string, now: Date): string {
  const at = new Date(iso);
  const minutes = Math.round((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

const ALERT_LOOK: Record<string, { tone: WatchTone; icon: WatchIcon }> = {
  settlement_started: { tone: "attention", icon: "news" },
  challenged: { tone: "error", icon: "flag" },
  settled: { tone: "ok", icon: "check" },
  rules_changed: { tone: "attention", icon: "book" },
};

export function watchPageView(w: WatchApi, now: Date): WatchPageView {
  const settled = w.markets.filter((m) => m.status === "settled").length;
  const until = new Date(w.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const n = w.markets.length;
  const markets = n === 1 ? "market" : "markets";
  const ended = w.status !== "active";
  return {
    ended,
    notice: ended
      ? { tone: settled === n ? "ok" : "waiting", title: "This watch has ended", body: `${settled} of ${n} ${markets} settled.` }
      : { tone: "ok", title: `Watching ${n} ${markets}`, body: `${settled ? `${settled} settled so far. ` : ""}Ends when every market settles, or on ${until}. Alerts go to your bell, and to Telegram if it is linked.` },
    markets: w.markets.map(marketRow),
    alerts: [...w.alerts].reverse().map((a) => ({ title: a.title, body: a.body, when: whenText(a.at, now), ...(ALERT_LOOK[a.kind] ?? { tone: "waiting" as const, icon: "news" as const }) })),
  };
}
