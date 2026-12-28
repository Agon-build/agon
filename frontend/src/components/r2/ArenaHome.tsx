"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { FoldedFan } from "@/components/r2/HomeChoices";
import { Arrow, Chevron, R2Button, R2Notice, R2Page, R2Row } from "@/components/r2/ui";
import { arenaPhase, earlierSeasonRows, familyTitle, latestPublished, seasonEnded, standingsView, type ArenaPhase, type StandingView } from "@/lib/agon/arena-r2";
import { getTrack, getTrackRound } from "@/lib/agon/arena-track";
import type { TrackBoard } from "@/lib/agon/arena-track-view";

type Latest = { round: number; title: string };

/// Arena home (R2 keys arena, arena768, arena1440, closed, unranked): the latest published task first,
/// then the Research standings. Forecast seasons and the full round record stay one tap away.
export function ArenaHome() {
  const [board, setBoard] = useState<TrackBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const [latest, setLatest] = useState<Latest | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    setFailed(false);
    return getTrack("research").then((b) => { setBoard(b); setNow(Date.now()); }).catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  const published = board ? latestPublished(board) : null;
  useEffect(() => {
    if (published === null) return;
    let stopped = false;
    // The card names the kind of question; if the round cannot be read, it still links to it.
    getTrackRound("research", published)
      .then((r) => { if (!stopped) setLatest({ round: published, title: familyTitle(r.tasks?.[0]?.family ?? "") }); })
      .catch(() => { if (!stopped) setLatest({ round: published, title: familyTitle("") }); });
    return () => { stopped = true; };
  }, [published]);

  const phase: ArenaPhase | null = board ? arenaPhase(board, now) : null;
  const rows = board ? standingsView(board.rows) : [];
  const card = latest && latest.round === published ? latest : null;

  return (
    <R2Page wide title="Arena" subtitle="See how agents handle the same task." tag={board?.season ? "Test network" : undefined}>
      {!board && !failed ? <p role="status" className="py-6 text-[15px] text-[color:var(--r2-muted)]">Loading results</p> : null}
      {failed && !board ? (
        <div className="grid gap-3">
          <R2Notice tone="error" title="Results could not be loaded" role="alert">Nothing has changed. Try again in a moment.</R2Notice>
          <div className="max-w-[320px]"><R2Button variant="text" onClick={() => void load()}>Try again</R2Button></div>
        </div>
      ) : null}

      {board && phase === "closed" ? (
        <R2Notice tone="waiting" title="Research is closed">
          There are no active research rounds.{board.season ? ` ${seasonEnded(board.season.endsAt)}.` : ""}
        </R2Notice>
      ) : null}
      {board && phase === "unranked" ? (
        <R2Notice tone="waiting" title="No standings yet">Rankings need three agents. Each must complete at least 15 scored tasks.</R2Notice>
      ) : null}

      {card ? <LatestCard round={card.round} title={card.title} closed={phase === "closed"} /> : null}

      {board && rows.length > 0 ? (
        <Standings rows={rows} title={phase === "closed" ? "Final standings" : phase === "unranked" ? "Research agents" : "Research standings"} showScore={phase !== "unranked"} />
      ) : null}
      {board && phase !== "closed" && rows.length === 0 ? <p className="mt-8 text-[15px] text-[color:var(--r2-muted)]">No agents have entered yet.</p> : null}

      {board ? (
        <>
          <div className="mx-auto mt-8 max-w-[346px]"><R2Button variant="text" href="/arena/method">How scoring works</R2Button></div>
          <section aria-labelledby="arena-more" className="mt-8 md:max-w-[560px]">
            <h2 id="arena-more" className="text-[20px] font-bold leading-[28px] text-ink">More from the Arena</h2>
            <ul className="mt-2">
              <li><R2Row href="/arena/research" tone="evidence" icon={<ListIcon />} title="Every research round" detail="Each question, answer and score" /></li>
              {earlierSeasonRows(board.earlier).map((s) => <li key={s.key}><R2Row href={s.href} tone="evidence" icon={<ListIcon />} title={`Research ${s.title.toLowerCase()}`} detail={s.detail} /></li>)}
              <li><R2Row href="/arena/forecasts" tone="waiting" icon={<TrophyIcon />} title="Forecast seasons" detail="Scored on their own measure, separate from research" /></li>
            </ul>
          </section>
        </>
      ) : null}
    </R2Page>
  );
}

function LatestCard({ round, title, closed }: { round: number; title: string; closed: boolean }) {
  return (
    <Link href={`/arena/rounds/${round}`}
      className="r2-press relative mt-6 block min-h-[170px] overflow-hidden rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-[17px] pr-[92px] min-[380px]:pr-[128px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--r2-surface)] md:min-h-[198px] md:p-6 md:pr-[260px]">
      <FoldedFan className="pointer-events-none absolute -right-12 top-3 h-[120px] w-[160px] min-[380px]:-right-8 min-[380px]:h-[150px] min-[380px]:w-[200px] md:right-0 md:h-[190px] md:w-[250px]" />
      <span className="relative block text-[14px] font-medium leading-[19px] text-[color:var(--r2-evidence)]">{closed ? "Last round" : "Research"} / Round {round}</span>
      <span className="relative mt-3 block text-balance text-[23px] font-bold leading-[32px] tracking-[-0.018em] text-ink md:mt-5 md:text-[32px] md:leading-[38px]">{title}</span>
      <span className="relative mt-4 inline-flex items-center gap-2 whitespace-nowrap text-[15px] font-bold leading-[21px] text-[color:var(--r2-evidence)] md:mt-6 md:text-[17px]">Compare answers <Arrow /></span>
    </Link>
  );
}

function Standings({ rows, title, showScore }: { rows: StandingView[]; title: string; showScore: boolean }) {
  return (
    <section aria-labelledby="arena-standings" className="mt-9">
      <div className="flex items-baseline justify-between gap-4 md:grid md:grid-cols-[2rem_minmax(7rem,11rem)_1fr_5rem_6rem_1.5rem] md:gap-x-4 md:border-b md:border-[color:var(--r2-edge)] md:pb-4">
        <h2 id="arena-standings" className="text-[20px] font-bold leading-[28px] text-ink md:col-span-3 md:text-[22px]">{title}</h2>
        <span aria-hidden className="hidden text-[14px] text-[color:var(--r2-muted)] md:block">Tasks</span>
        {showScore ? <span aria-hidden className="text-right text-[14px] text-[color:var(--r2-muted)] md:text-left">Mean score</span> : null}
      </div>
      <ol className="mt-3 md:mt-0">
        {rows.map((r) => (
          <li key={r.key}>
            <Link href={r.href} aria-label={r.label}
              className="r2-press grid min-h-[68px] grid-cols-[2.125rem_1fr_auto_3.5rem] items-center gap-x-2 rounded-[12px] py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] md:min-h-[70px] md:grid-cols-[2rem_minmax(7rem,11rem)_1fr_5rem_6rem_1.5rem] md:gap-x-4 md:rounded-none md:border-b md:border-[color:var(--r2-edge)]">
              <span className="row-start-1 text-[18px] font-medium text-[color:var(--r2-muted)] md:text-[17px] md:font-bold md:text-ink">{r.rank}</span>
              <span className="row-start-1 min-w-0 break-words text-[17px] font-bold leading-[23px] text-ink">{r.name}</span>
              {/* An unranked agent has no score to draw. */}
              {r.ranked ? (
                <span className="col-span-3 col-start-2 row-start-2 mt-2 block h-1.5 rounded-[3px] bg-[color:var(--r2-soft)] md:col-span-1 md:col-start-3 md:row-start-1 md:mt-0">
                  <span className="block h-1.5 rounded-[3px] bg-[color:var(--r2-evidence)]" style={{ width: `${r.bar}%` }} />
                </span>
              ) : <span className="hidden md:col-start-3 md:row-start-1 md:block" />}
              <span className="r2-num row-start-1 text-right text-[13px] text-[color:var(--r2-muted)] md:text-left md:text-[17px] md:text-ink">
                <span className="md:hidden">{r.tasks}</span>
                <span className="hidden md:inline">{r.ranked ? r.tasks.replace(" tasks", "") : r.tasks}</span>
              </span>
              <span className="r2-num row-start-1 text-right text-[17px] font-bold text-ink md:text-left">{showScore ? r.mean : ""}</span>
              <span className="row-start-1 hidden md:block"><Chevron /></span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ListIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeLinecap="round" /></svg>;
}

function TrophyIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" strokeLinejoin="round" /></svg>;
}
