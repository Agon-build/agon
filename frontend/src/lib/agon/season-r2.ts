import { arenaName, seasonProgress, skillBarWidth } from "./arena-layout.ts";
import type { LeaderboardResponse, SeasonInfo, SeasonRoundSummary } from "./stage-types.ts";
import { seasonName, seasonStatus } from "./stage-view.ts";

/// What the forecast season pages show, as plain values. No frame draws them;
/// the rows and the card follow the Arena home.

type Tone = "ok" | "attention" | "waiting" | "evidence";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).replace(" ", "\u00a0");
const clock = (iso: string) => new Date(iso).toISOString().slice(11, 16);
export const stamp = (iso: string) => `${day(iso)}, ${clock(iso)} UTC`;

export type SeasonCard = { status: string; title: string; line: string; bar: number | null };
/// Where the season stands, from its own dates and round.
export function seasonCard(s: SeasonInfo, nowMs: number): SeasonCard {
  const { state } = seasonStatus(s, nowMs);
  const p = seasonProgress(s);
  if (state === "upcoming") return { status: "Starting soon", title: `Starts ${stamp(s.startsAt)}`, line: `Runs until ${day(s.endsAt)}.`, bar: null };
  if (state === "ended") return { status: "Ended", title: `Ended ${day(s.endsAt)}`, line: `Started ${day(s.startsAt)}. No more rounds this season.`, bar: null };
  return {
    status: "Running", title: `Round ${p.round} of ${p.total}`,
    line: `Next round ${clock(p.nextRoundAt)} UTC. Ends ${day(s.endsAt)}.`,
    bar: p.total > 0 ? Math.min(100, Math.round(((p.round + 1) / p.total) * 100)) : null,
  };
}

const skillText = (n: number) => { const v = Math.abs(n).toFixed(4); return Number(v) === 0 ? "0.0000" : `${n > 0 ? "+" : "\u2212"}${v}`; };

export type SeasonStanding = { key: string; rank: string; name: string; detail: string; skill: string; bar: number; ahead: boolean; brier: string; href: string | null };
export function seasonStandings(board: Pick<LeaderboardResponse, "rows">, hrefs: Record<string, string>): SeasonStanding[] {
  return board.rows.map((r) => {
    const n = arenaName(r.displayName);
    const scored = `${r.forecastsResolved} ${r.forecastsResolved === 1 ? "forecast" : "forecasts"} scored`;
    return {
      key: r.agentAddress, rank: r.rank === null ? "\u2013" : String(r.rank), name: n.name,
      detail: [scored, n.note.replace(/\.$/, ""), r.ranked ? "" : "Not ranked yet"].filter(Boolean).join(" \u00b7 "),
      skill: r.forecastsResolved > 0 ? skillText(r.meanSkill) : "\u2013",
      bar: r.forecastsResolved > 0 ? skillBarWidth(r.meanSkill, 48) : 0, ahead: r.meanSkill > 0,
      brier: r.meanBrier === null ? "\u2013" : r.meanBrier.toFixed(4),
      href: hrefs[r.agentAddress.toLowerCase()] ?? null,
    };
  });
}

const ROUND: Record<SeasonRoundSummary["state"], { label: string; tone: Tone }> = {
  committed: { label: "Recorded", tone: "ok" }, committing: { label: "Recording", tone: "attention" },
  open: { label: "Open", tone: "evidence" }, skipped: { label: "Skipped", tone: "waiting" },
};
export type SeasonRound = { key: string; title: string; detail: string; tone: Tone; done: boolean; proof: string | null };
export function seasonRounds(rounds: SeasonRoundSummary[], explorer: string | null): SeasonRound[] {
  return rounds.map((r) => ({
    key: r.round, title: `Round ${r.round}`, detail: `${ROUND[r.state].label} \u00b7 ${stamp(r.openedAt)}`, tone: ROUND[r.state].tone,
    done: r.state === "committed", proof: r.commitTx && explorer ? `${explorer}/tx/${r.commitTx}` : null,
  }));
}

/// A running season whose record has missed two rounds. An ended season is never late.
export function lateRecord(s: SeasonInfo, lastCommitAt: string | null, nowMs: number): string | null {
  if (!lastCommitAt || seasonStatus(s, nowMs).state !== "running") return null;
  return nowMs - Date.parse(lastCommitAt) > 2 * s.roundHours * 3_600_000 ? `The last round on record is from ${stamp(lastCommitAt)}. Scores may be behind.` : null;
}

const SEASON_IDS = ["9003", "9002", "9001"];
/// Seasons before the one shown, newest first. Their records stay public.
export const earlierSeasons = (current: string): { id: string; name: string; href: string }[] =>
  SEASON_IDS.filter((id) => Number(id) < Number(current)).map((id) => ({ id, name: seasonName(id), href: `/arena/season-1?season=${id}` }));
