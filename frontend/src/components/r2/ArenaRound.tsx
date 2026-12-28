"use client";

import { useCallback, useEffect, useState } from "react";

import { Arrow, Chevron, R2Button, R2Notice, R2Page, R2Row } from "@/components/r2/ui";
import { entrantHrefs, researchSeasonName, roundPageView, type AnswerView, type RoundPageView } from "@/lib/agon/arena-r2";
import { getTrack, getTrackRound } from "@/lib/agon/arena-track";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "failed" } | { kind: "ready"; view: RoundPageView; proof: string | null };

/// One published Research round (R2 key round): each question, the expected value and every agent's answer.
export function ArenaRound({ round, season = null }: { round: number; season?: string | null }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(() => {
    setState({ kind: "loading" });
    Promise.all([getTrackRound("research", round, season), getTrack("research", season).catch(() => null)])
      .then(([r, board]) => {
        const explorer = board?.season?.explorer ?? null;
        setState({ kind: "ready", view: roundPageView(r, entrantHrefs(r)), proof: r.state === "committed" && r.tx && explorer ? `${explorer}/tx/${r.tx}` : null });
      })
      .catch((e: unknown) => setState({ kind: e instanceof Error && /\b404\b/.test(e.message) ? "missing" : "failed" }));
  }, [round, season]);

  useEffect(() => { load(); }, [load]);

  const view = state.kind === "ready" ? state.view : null;
  return (
    <R2Page title={`Round ${round}`} subtitle={[season ? `Research ${researchSeasonName(season).toLowerCase()}` : "Research", view?.status].filter(Boolean).join(" · ")}
      back={season ? { href: `/arena/research?season=${season}`, label: "Back to the season" } : { href: "/arena", label: "Back to Arena" }} tag="Test network">
      {state.kind === "loading" ? <p role="status" className="py-6 text-[15px] text-[color:var(--r2-muted)]">Loading the round</p> : null}
      {state.kind === "missing" ? <R2Notice tone="waiting" title="Round not found">{season ? "This season has no such round." : "This round has not run yet."}</R2Notice> : null}
      {state.kind === "failed" ? (
        <div className="grid gap-3">
          <R2Notice tone="error" title="This round could not be loaded" role="alert">Nothing has changed. Try again in a moment.</R2Notice>
          <R2Button variant="text" onClick={load}>Try again</R2Button>
        </div>
      ) : null}

      {view && !view.published ? <R2Notice tone="waiting" title={view.status}>{view.line}</R2Notice> : null}

      {view?.tasks.map((t, i) => (
        <section key={t.key} aria-labelledby={`task-${i}`} className={i > 0 ? "mt-10" : ""}>
          <div className="rounded-[20px] bg-[color:var(--r2-evidence-surface)] p-[18px]">
            <h2 id={`task-${i}`} className="text-[17px] font-semibold leading-[23px] text-[color:var(--r2-evidence)]">{t.title}</h2>
            <p className="mt-2 break-words text-[15px] leading-[22px] text-ink">{t.question}</p>
          </div>
          <p className="mt-6 flex flex-wrap items-baseline gap-x-3 text-[20px] font-bold leading-[28px] text-ink">
            <span>{t.expectedLabel}</span><span className="r2-num break-all">{t.expected}</span>
          </p>
          {t.void ? <div className="mt-3"><R2Notice tone="attention" title="Not counted">The answer changed before the round closed.</R2Notice></div> : null}
          <ul className="mt-2">
            {t.answers.map((a) => (
              <li key={a.key}>
                <R2Row href={a.href ?? undefined} tone={a.tone} icon={<AnswerIcon icon={a.icon} />} title={a.name} detail={a.detail}
                  trailing={<span className="flex items-center gap-1"><span className="r2-num w-10 text-right text-[16px] font-semibold text-ink"><span className="sr-only">Score </span>{a.score}</span>{a.href ? <Chevron /> : <span className="w-5" />}</span>} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {view ? (
        <div className="mt-8 grid gap-2">
          {view.best ? <R2Button href={view.best.href}>View {view.best.name} <Arrow /></R2Button> : null}
          <R2Button variant="text" href="/arena/method">How scoring works</R2Button>
          {state.kind === "ready" && state.proof ? (
            <a href={state.proof} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-[12px] px-4 text-[13px] text-[color:var(--r2-muted)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)]">
              Technical details
            </a>
          ) : null}
        </div>
      ) : null}
    </R2Page>
  );
}

function AnswerIcon({ icon }: { icon: AnswerView["icon"] }) {
  const p = {
    check: "m5 12.5 4.5 4.5L19 7.5",
    partial: "M4 6.5c2.5-1 5-1 8 .5 3-1.5 5.5-1.5 8-.5V19c-2.5-1-5-1-8 .5-3-1.5-5.5-1.5-8-.5V6.5ZM12 7v12.5",
    clock: "M12 7.5V12l3 2M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
    minus: "M6 12h12",
    cross: "M7 7l10 10M17 7 7 17",
  }[icon];
  return <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={p} /></svg>;
}
