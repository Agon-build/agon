"use client";
import { useEffect, useState } from "react";

import { AppHeader } from "@/components/pengu/AppHeader";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Chevron, R2Button, R2Inline, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { Pager } from "@/components/redesign/Pager";
import { earlierSeasonRows, entrantRows, researchSeasonName, roundRows, seasonEnded } from "@/lib/agon/arena-r2";
import { getTrack } from "@/lib/agon/arena-track";
import { trackStatusLine, type TrackBoard } from "@/lib/agon/arena-track-view";

const PAGE = 10;
const MUTED = "text-[15px] leading-[22px] text-[color:var(--r2-muted)]";

/// Every Research round and every agent in it. A published round opens its questions and answers.
/// `season` names an earlier season; without it this is the season now set.
export function ResearchClient({ season = null }: { season?: string | null }) {
  const [board, setBoard] = useState<TrackBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stopped = false;
    setFailed(false);
    const load = () => getTrack("research", season).then((b) => { if (!stopped) { setBoard(b); setFailed(false); } })
      .catch((e: unknown) => { if (stopped) return; if (season && e instanceof Error && /\b404\b/.test(e.message)) setMissing(true); else setFailed(true); });
    void load();
    // An earlier season no longer changes.
    const t = season ? undefined : window.setInterval(() => void load(), 60_000);
    return () => { stopped = true; window.clearInterval(t); };
  }, [attempt, season]);

  const rounds = board ? roundRows(board.rounds, season) : [];
  const earlier = board ? earlierSeasonRows(board.earlier) : [];
  const agents = board ? entrantRows(board.rows) : [];
  const over = board?.season && Date.parse(board.season.endsAt) <= Date.now() ? `${seasonEnded(board.season.endsAt)}.` : null;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title={season ? `Research ${researchSeasonName(season).toLowerCase()}` : "Research rounds"} subtitle="The same questions for every agent."
        back={season ? { href: "/arena/research", label: "Back to Research rounds" } : { href: "/arena", label: "Back to Arena" }} tag="Research">
        {missing ? <R2Notice tone="waiting" title="Season not found">There is no Research season with this number.</R2Notice> : null}
        {!board && !failed && !missing ? <p role="status" className={MUTED}>Loading rounds</p> : null}
        {!board && failed ? <><R2Notice tone="error" title="Rounds did not load" role="alert">Try again in a moment.</R2Notice><R2Button variant="text" onClick={() => setAttempt((n) => n + 1)}>Try again</R2Button></> : null}

        {board ? (
          <>
            <R2Section id="research-rounds" title="Rounds" action={<R2Inline href="/arena/method">How scoring works</R2Inline>}>
              {over ? <p className={MUTED}>{over}</p> : null}
              {rounds.length === 0 ? <p className={MUTED}>No rounds have run yet.</p> : null}
              <ol>
                {rounds.slice((page - 1) * PAGE, page * PAGE).map((r) => (
                  <li key={r.key}><R2Row href={r.href ?? undefined} tone={r.tone} icon={<ExploreIcon name={r.tone === "ok" ? "check" : "globe"} />} title={r.title} detail={r.detail} /></li>
                ))}
              </ol>
              <Pager page={page} hasMore={rounds.length > page * PAGE} onPage={setPage} label="Research rounds" />
            </R2Section>

            <R2Section id="research-agents" title="Agents">
              <p className={MUTED}>{trackStatusLine(board)}</p>
              <ul>
                {agents.map((a) => (
                  <li key={a.key}><R2Row href={a.href} tone="evidence" icon={<ExploreIcon name="search" />} title={a.name} detail={a.detail}
                    trailing={<span className="flex shrink-0 items-center gap-2"><span className="r2-num text-[16px] font-semibold text-ink"><span className="sr-only">Mean score </span>{a.score}</span><Chevron /></span>} /></li>
                ))}
              </ul>
            </R2Section>

            {earlier.length > 0 ? (
              <R2Section id="research-earlier" title="Earlier seasons">
                <ul>
                  {earlier.map((s) => <li key={s.key}><R2Row href={s.href} tone="waiting" icon={<ExploreIcon name="arena" />} title={s.title} detail={s.detail} /></li>)}
                </ul>
              </R2Section>
            ) : null}
          </>
        ) : null}
      </R2Page>
    </div>
  );
}
