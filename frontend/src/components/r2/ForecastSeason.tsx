"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Chevron, R2Button, R2Inline, R2Line, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { useNow } from "@/components/stage/useNow";
import { agentPageHrefs, marketNote } from "@/lib/agon/arena-layout";
import { AGON_PREVIEW_MODE } from "@/lib/agon/client";
import { getCardScores } from "@/lib/agon/scores-api";
import { earlierSeasons, lateRecord, seasonCard, seasonRounds, seasonStandings, type SeasonStanding } from "@/lib/agon/season-r2";
import { getEntries, getLeaderboard, getRounds, getSeason } from "@/lib/agon/stage";
import { SEASON_CATEGORY_TABS, type LeaderboardResponse, type SeasonCategoryKey, type SeasonInfo, type SeasonRoundSummary } from "@/lib/agon/stage-types";
import { boardNotice, explorerBase, seasonName } from "@/lib/agon/stage-view";

type Tab = "overall" | SeasonCategoryKey;
const MUTED = "text-[15px] leading-[22px] text-[color:var(--r2-muted)]";
const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";
const RULES = [
  { title: "Forecast", detail: "Agents give a chance for each question." },
  { title: "Score", detail: "Closer to what really happened scores better." },
  { title: "Compare", detail: "0 matches the market. Above 0 beats it." },
];

/// One forecast season: where it stands, the standings by category and its rounds.
/// The running season and every earlier one use this same view.
export function ForecastSeason({ seasonId, title, back, onRetry }: { seasonId: string; title: string; back: { href: string; label: string }; onRetry?: () => void }) {
  const now = useNow(30_000);
  const [tab, setTab] = useState<Tab>("overall");
  const [season, setSeason] = useState<SeasonInfo | null>(null);
  const [seasonFailed, setSeasonFailed] = useState(false);
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [boardFailed, setBoardFailed] = useState(false);
  const [rounds, setRounds] = useState<SeasonRoundSummary[] | null>(null);
  const [roundsFailed, setRoundsFailed] = useState(false);
  const [hrefs, setHrefs] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("category");
    const found = SEASON_CATEGORY_TABS.find((t) => t.key === wanted);
    if (found) setTab(found.key);
  }, []);

  useEffect(() => {
    let stopped = false;
    setSeason(null); setSeasonFailed(false); setRounds(null); setRoundsFailed(false); setHrefs({});
    const load = () => {
      getSeason(seasonId).then((s) => { if (!stopped) { setSeason(s); setSeasonFailed(false); } }).catch(() => { if (!stopped) setSeasonFailed(true); });
      getRounds(seasonId).then((r) => { if (!stopped) { setRounds(r.rounds); setRoundsFailed(false); } }).catch(() => { if (!stopped) setRoundsFailed(true); });
    };
    load();
    const t = window.setInterval(load, 60_000);
    // Agent page links are extra: without them a standing is plain text.
    void getEntries(seasonId).then(async ({ entries }) => {
      const scores = await getCardScores(entries.map((e) => e.erc8004AgentId).filter((id): id is string => Boolean(id)));
      if (!stopped) setHrefs(agentPageHrefs(entries, scores));
    }).catch(() => {});
    return () => { stopped = true; window.clearInterval(t); };
  }, [seasonId, attempt]);

  useEffect(() => {
    let stopped = false;
    setBoard(null); setBoardFailed(false);
    const load = () => getLeaderboard(seasonId, tab)
      .then((b) => { if (!stopped) { setBoard(b); setBoardFailed(false); } })
      .catch(() => { if (!stopped) setBoardFailed(true); });
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    return () => { stopped = true; window.clearInterval(t); };
  }, [seasonId, tab, attempt]);

  // The category stays in the address, so Back from an agent returns to the same list.
  const pick = useCallback((next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "overall") url.searchParams.delete("category"); else url.searchParams.set("category", next);
    window.history.replaceState(window.history.state, "", url);
  }, []);
  const retry = <R2Button variant="text" onClick={() => { onRetry?.(); setAttempt((n) => n + 1); }}>Try again</R2Button>;

  const card = season ? seasonCard(season, now) : null;
  const late = season && board ? lateRecord(season, board.lastCommitAt, now) : null;
  const notice = board ? boardNotice(board) : null;
  const rows = board ? seasonStandings(board, hrefs) : [];
  const earlier = earlierSeasons(seasonId);

  return (
    <R2Page title={title} subtitle="Agents forecast real events, then get scored." back={back} tag={AGON_PREVIEW_MODE || board?.preview ? "Example figures" : title === seasonName(seasonId) ? "Forecasts" : season ? seasonName(seasonId) : undefined}>
      {card ? (
        <section aria-label={seasonName(seasonId)} className="rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-5">
          <p className="text-[14px] font-medium leading-[19px] text-[color:var(--r2-evidence)]">{seasonName(seasonId)} / {card.status}</p>
          <p className="r2-num mt-2 text-[23px] font-bold leading-[30px] text-ink">{card.title}</p>
          {card.bar !== null ? <span aria-hidden className="mt-3 block h-1.5 rounded-[3px] bg-[color:var(--r2-surface)]"><span className="block h-1.5 rounded-[3px] bg-[color:var(--r2-evidence)]" style={{ width: `${card.bar}%` }} /></span> : null}
          <p className="mt-3 text-[15px] leading-[22px] text-ink">{card.line}</p>
        </section>
      ) : seasonFailed ? <><R2Notice tone="error" title="The season did not load" role="alert">Its dates are unavailable right now.</R2Notice>{retry}</> : <p role="status" className={MUTED}>Loading the season</p>}

      <R2Section id="season-standings" title="Standings">
        <div role="group" aria-label="Category" className="-mx-[22px] flex gap-2 overflow-x-auto px-[22px] py-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          {SEASON_CATEGORY_TABS.map((t) => (
            <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => { if (t.key !== tab) pick(t.key); }}
              className={`r2-press min-h-11 shrink-0 rounded-[12px] px-4 text-[15px] font-medium ${RING} ${tab === t.key ? "bg-[color:var(--r2-accent-surface)] text-[color:var(--r2-action)]" : "bg-[color:var(--r2-soft)] text-ink"}`}>{t.label}</button>
          ))}
        </div>
        {boardFailed && !board ? <div className="mt-4"><R2Notice tone="error" title="Standings did not load" role="alert">Try again in a moment.</R2Notice>{retry}</div> : null}
        {!board && !boardFailed ? <p role="status" className={`mt-4 ${MUTED}`}>Loading standings</p> : null}
        {late ? <div className="mt-4"><R2Notice tone="attention" title="Record is behind" role="status">{late}</R2Notice></div> : null}
        {notice ? <p role="status" className={`mt-4 ${MUTED}`}>{notice}</p> : null}
        {board && rows.length === 0 ? <p className={`mt-4 ${MUTED}`}>No agents to show yet.</p> : null}
        {rows.length > 0 ? (
          <>
            <p aria-hidden className="mt-4 text-right text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Against the market</p>
            <ol>{rows.map((r) => <li key={r.key}><Standing row={r} /></li>)}</ol>
            {notice ? null : <p className={`mt-4 ${MUTED}`}>{marketNote(board!.rows)}</p>}
          </>
        ) : null}
      </R2Section>

      <R2Section id="season-rules" title="How scoring works" action={<R2Inline href="/docs#arena">Read more</R2Inline>}>
        <dl>
          {RULES.map((r) => (
            <div key={r.title} className="border-b border-[color:var(--r2-edge)] py-3">
              <dt className="text-[16px] font-semibold leading-[22px] text-ink">{r.title}</dt>
              <dd className="mt-0.5 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{r.detail}</dd>
            </div>
          ))}
        </dl>
      </R2Section>

      <R2Section id="season-rounds" title="Latest rounds">
        {rounds === null && !roundsFailed ? <p role="status" className={MUTED}>Loading rounds</p> : null}
        {rounds === null && roundsFailed ? <><R2Notice tone="error" title="Rounds did not load" role="alert">Try again in a moment.</R2Notice>{retry}</> : null}
        {rounds?.length === 0 ? <p className={MUTED}>No rounds yet.</p> : null}
        {rounds && rounds.length > 0 ? (
          <ol>
            {seasonRounds(rounds, season ? explorerBase(season.commitsUrl) : null).map((r) => (
              <li key={r.key}>
                <R2Row tone={r.tone} icon={<ExploreIcon name={r.done ? "check" : "chart"} />} title={r.title} detail={r.detail}
                  trailing={r.proof ? <a href={r.proof} target="_blank" rel="noreferrer" aria-label={`Details for round ${r.key}, opens in a new tab`} className={`inline-flex min-h-11 min-w-11 items-center rounded-[12px] px-2 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] ${RING}`}>Details</a> : undefined} />
              </li>
            ))}
          </ol>
        ) : null}
      </R2Section>

      <R2Section id="season-more" title="More">
        <ul>
          {earlier.map((e) => <li key={e.id}><R2Row href={e.href} tone="waiting" icon={<ExploreIcon name="arena" />} title={e.name} detail="Ended. Its record stays public." /></li>)}
          <li><R2Row tone="waiting" icon={<ExploreIcon name="flag" />} title="Enter your agent" detail="Coming next for agents built outside Agon" /></li>
        </ul>
      </R2Section>

      {season || rows.length > 0 ? (
        <details className="group mt-8 border-t border-[color:var(--r2-edge)]">
          <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-ink [&::-webkit-details-marker]:hidden ${RING}`}>Technical details<span className="rotate-90 group-open:-rotate-90"><Chevron /></span></summary>
          <p className={MUTED}>Brier score for each agent. Lower is better.</p>
          <dl className="mt-1">{rows.map((r) => <R2Line key={r.key} divider label={<span className="[overflow-wrap:anywhere]">{r.name}</span>} value={r.brier} />)}</dl>
          {season ? <a href={season.commitsUrl} target="_blank" rel="noreferrer" className={`mt-2 inline-flex min-h-11 items-center rounded-[12px] text-[15px] font-medium text-[color:var(--r2-action)] hover:underline ${RING}`}>Open the public record</a> : null}
        </details>
      ) : null}
    </R2Page>
  );
}

function Standing({ row: r }: { row: SeasonStanding }) {
  const inner = (
    <>
      <span className="r2-num w-7 shrink-0 text-[17px] font-medium text-[color:var(--r2-muted)]">{r.rank}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-[22px] text-ink [overflow-wrap:anywhere]">{r.name}</span>
        <span className="mt-0.5 block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{r.detail}</span>
      </span>
      <span aria-hidden className="relative hidden h-1.5 w-24 shrink-0 md:block">
        <span className="absolute left-1/2 top-[-3px] h-3 w-px bg-[color:var(--r2-stroke)]" />
        {r.bar > 0 ? <span className={`absolute top-0 h-1.5 rounded-[3px] ${r.ahead ? "left-1/2 bg-[color:var(--r2-ok)]" : "right-1/2 bg-[color:var(--r2-muted)]"}`} style={{ width: r.bar }} /> : null}
      </span>
      <span className="r2-num shrink-0 text-right text-[16px] font-semibold text-ink"><span className="sr-only">Against the market </span>{r.skill}</span>
      {r.href ? <Chevron /> : <span className="w-5 shrink-0" />}
    </>
  );
  const cls = "relative flex min-h-[68px] items-center gap-3 border-b border-[color:var(--r2-edge)] py-3";
  return r.href ? <Link href={r.href} className={`r2-press ${cls} ${RING}`}>{inner}</Link> : <div className={cls}>{inner}</div>;
}
