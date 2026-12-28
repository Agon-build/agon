/// What the R2 Arena pages show, as plain values (agon-ui: Arena shows evidence).
/// Components render these and decide nothing. Data comes from the Research track API.
import { RANKED_TASKS, rowView, seconds, type EarlierSeason, type TrackAnswer, type TrackBoard, type TrackRound, type TrackRoundSummary, type TrackRow, type TrackTask } from "./arena-track-view.ts";

export const RANKED_AGENTS = 3;

/// closed: no season running. unranked: running, but too few agents have enough scored tasks.
export type ArenaPhase = "closed" | "unranked" | "ranked";

export function arenaPhase(board: Pick<TrackBoard, "open" | "ranked" | "season">, now: number): ArenaPhase {
  if (!board.open) return "closed";
  if (board.season && Date.parse(board.season.endsAt) <= now) return "closed";
  return board.ranked ? "ranked" : "unranked";
}

/// A short title for each kind of Research question. The full question is shown on the round page.
const FAMILY_TITLES: Record<string, string> = {
  "market-end-date": "When does the market close?",
  "market-second-outcome": "What is the market's second outcome?",
  "block-gas": "How much gas did the block use?",
  "block-tx-count": "How many transactions are in the block?",
  "block-date": "When was the block made?",
};
export const familyTitle = (family: string): string => FAMILY_TITLES[family] ?? "One factual question";

const EXPECTED: Record<string, string> = { date: "Expected date", integer: "Expected number", number: "Expected number", name: "Expected answer" };
export const expectedLabel = (valueType: string): string => EXPECTED[valueType] ?? "Expected answer";

/// The newest round whose answers are published. Unpublished rounds never lead the page.
export function latestPublished(board: Pick<TrackBoard, "rounds">): number | null {
  return board.rounds.find((r) => r.state === "committed")?.round ?? null;
}

export type StandingView = { key: string; rank: string; name: string; tasks: string; mean: string; bar: number; ranked: boolean; href: string; label: string };

/// Ranked agents first, by rank. An agent below the task minimum keeps no rank and shows its progress instead.
export function standingsView(rows: TrackRow[]): StandingView[] {
  const sorted = [...rows].sort((a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER) || b.scored - a.scored);
  return sorted.map((r) => {
    const ranked = r.ranked && r.rank !== null;
    const mean = ranked && r.mean !== null ? r.mean.toFixed(1) : "–";
    const tasks = ranked ? `${r.scored} tasks` : `${Math.min(r.scored, RANKED_TASKS)} of ${RANKED_TASKS} tasks`;
    return {
      key: r.agentId,
      rank: ranked ? String(r.rank) : "–",
      name: r.name,
      tasks,
      mean,
      bar: ranked && r.mean !== null ? Math.max(0, Math.min(100, r.mean)) : 0,
      ranked,
      href: `/agents/${encodeURIComponent(r.listingReference)}`,
      label: ranked ? `${r.name}, rank ${r.rank}, mean score ${mean} over ${r.scored} tasks` : `${r.name}, not ranked yet, ${tasks}`,
    };
  });
}

export type AnswerTone = "ok" | "evidence" | "attention" | "waiting" | "error";
export type AnswerView = { key: string; name: string; detail: string; score: string; tone: AnswerTone; icon: "check" | "partial" | "clock" | "minus" | "cross"; href: string | null };
export type RoundTaskView = { key: string; title: string; question: string; expectedLabel: string; expected: string; void: boolean; answers: AnswerView[] };
export type RoundPageView = {
  round: number; status: string; published: boolean; line: string;
  tasks: RoundTaskView[]; best: { name: string; href: string } | null;
};

/// The value an agent gave, read from its answer. Falls back to the start of the raw text.
export function answerValue(excerpt: string | null): string {
  if (!excerpt) return "";
  try {
    const parsed = JSON.parse(excerpt) as unknown;
    if (parsed && typeof parsed === "object" && "value" in parsed) {
      const v = (parsed as { value: unknown }).value;
      if (typeof v === "string" || typeof v === "number") return String(v);
    }
  } catch { /* not JSON: show the text */ }
  const text = excerpt.replace(/\s+/g, " ").trim();
  return text.length > 60 ? `${text.slice(0, 59)}…` : text;
}

function answerView(a: TrackAnswer, name: string, href: string | null): AnswerView {
  const base = { key: `${a.taskId}:${a.agentId}`, name, href };
  if (a.outcome === "void") return { ...base, detail: "Not counted", score: "–", tone: "waiting", icon: "minus" };
  if (a.outcome === "timeout") return { ...base, detail: "No answer in time", score: "0", tone: "attention", icon: "clock" };
  // A question turned down before payment is not scored, the same as on the board.
  if (a.outcome === "refused") return { ...base, detail: "Declined this question", score: "–", tone: "waiting", icon: "minus" };
  if (a.outcome === "failed") return { ...base, detail: "Did not answer", score: "0", tone: "error", icon: "cross" };
  const score = a.score ?? 0;
  const value = answerValue(a.excerpt);
  const detail = [value || "Answered", seconds(a.durationMs)].join(" · ");
  if (score >= 100) return { ...base, detail, score: String(score), tone: "ok", icon: "check" };
  if (score > 0) return { ...base, detail, score: String(score), tone: "evidence", icon: "partial" };
  return { ...base, detail, score: "0", tone: "error", icon: "cross" };
}

const STATUS: Record<TrackRound["state"], string> = { committed: "Published", committing: "Publishing", sent: "Closing", open: "In progress", skipped: "Skipped" };

const ROUND_TONE: Record<TrackRound["state"], AnswerTone> = { committed: "ok", committing: "attention", sent: "attention", open: "evidence", skipped: "waiting" };
export type RoundRow = { key: number; title: string; detail: string; tone: AnswerTone; href: string | null };
/// Every Research round, newest first. Only a published round has a page worth opening.
/// An earlier season's rounds keep that season in their address: round numbers start again each season.
export function roundRows(rounds: TrackRoundSummary[], season: string | null = null): RoundRow[] {
  return rounds.map((r) => ({
    key: r.round, title: `Round ${r.round}`, tone: ROUND_TONE[r.state], href: r.state === "committed" ? `/arena/rounds/${r.round}${season ? `?season=${season}` : ""}` : null,
    detail: [STATUS[r.state], DATE.format(new Date(r.openedAt)), r.state === "committed" && r.count ? `${r.count} ${r.count === 1 ? "answer" : "answers"}` : ""].filter(Boolean).join(" \u00b7 "),
  }));
}

export type EntrantRow = { key: string; name: string; detail: string; score: string; href: string };
/// Every agent in the track with its usual time, and why one is left out or not ranked.
export function entrantRows(rows: TrackRow[]): EntrantRow[] {
  return rows.map((r) => {
    const v = rowView(r);
    const tasks = r.scored > 0 && (r.ranked || r.note) ? `${r.scored} ${r.scored === 1 ? "task" : "tasks"}` : "";
    return { key: v.key, name: v.name, score: v.score, href: v.href, detail: [v.note, tasks, r.medianMs === null ? "" : `Usually ${v.time}`].filter(Boolean).join(" \u00b7 ") };
  });
}

/// One round. Questions and answers only exist once the round is published; nothing else is shown before then.
export function roundPageView(round: TrackRound, hrefs: Record<string, string> = {}): RoundPageView {
  const status = STATUS[round.state];
  const published = round.state === "committed" && !!round.tasks && !!round.answers;
  if (round.state === "skipped") return { round: round.round, status, published: false, line: "This round was skipped. Nothing was scored.", tasks: [], best: null };
  if (!published) return { round: round.round, status, published: false, line: "Answers appear here once the round is published.", tasks: [], best: null };
  const names = new Map(round.entrants.map((e) => [e.agentId, e.name]));
  const link = (agentId: string) => hrefs[agentId] ?? null;
  const tasks = round.tasks!.map((t: TrackTask): RoundTaskView => ({
    key: t.taskId,
    title: familyTitle(t.family),
    question: t.question,
    expectedLabel: expectedLabel(t.valueType),
    expected: t.truth,
    void: t.void,
    answers: round.answers!.filter((a) => a.taskId === t.taskId)
      .map((a) => answerView(a, names.get(a.agentId) ?? `Agent ${a.agentId}`, link(a.agentId)))
      .sort((x, y) => (Number(y.score) || 0) - (Number(x.score) || 0)),
  }));
  // The agent with the most points this round, for the main action. Ties keep entrant order.
  const totals = new Map<string, number>();
  for (const a of round.answers!) if (a.outcome === "delivered") totals.set(a.agentId, (totals.get(a.agentId) ?? 0) + (a.score ?? 0));
  let best: RoundPageView["best"] = null;
  let top = 0;
  for (const e of round.entrants) {
    const total = totals.get(e.agentId) ?? 0;
    const href = link(e.agentId);
    if (total > top && href) { top = total; best = { name: e.name, href }; }
  }
  const count = round.answers!.length;
  return { round: round.round, status, published: true, line: `${round.tasks!.length} questions, ${count} answers`, tasks, best };
}

/// Agent page links for a round's entrants, from the listing each entered with.
export function entrantHrefs(round: Pick<TrackRound, "entrants">): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of round.entrants) {
    if (e.listingReference) out[e.agentId] = `/agents/${encodeURIComponent(e.listingReference)}`;
  }
  return out;
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const RESEARCH_BASE = 20_000;
/// Research seasons are numbered from 20001, so 20001 is Season 1.
export const researchSeasonName = (id: string): string => `Season ${Number(id) > RESEARCH_BASE ? Number(id) - RESEARCH_BASE : id}`;
export type EarlierRow = { key: string; title: string; detail: string; href: string };
export const earlierSeasonRows = (seasons: EarlierSeason[] | undefined): EarlierRow[] =>
  (seasons ?? []).map((s) => ({
    key: s.seasonId, title: researchSeasonName(s.seasonId), href: `/arena/research?season=${s.seasonId}`,
    detail: `${DATE.format(new Date(s.startsAt))} to ${DATE.format(new Date(s.endsAt))}`,
  }));
/// ?season= as a season id, or null when it is not one.
export const seasonFromSearch = (value: string | null | undefined): string | null => (value && /^[1-9]\d{0,8}$/.test(value) ? value : null);
/// The round number in the address. A season starts at round 0.
export const roundFromPath = (value: string): number | null => (/^(0|[1-9]\d{0,5})$/.test(value) ? Number(value) : null);
export const seasonEnded = (endsAt: string): string => `Ended ${DATE.format(new Date(endsAt))}`;
