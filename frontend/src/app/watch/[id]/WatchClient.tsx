"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Arrow, IconTile, R2Button, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { StageShell } from "@/components/stage/StageShell";
import { STAGE_API_URL } from "@/lib/agon/stage";
import { watchPageView, type WatchApi, type WatchMarketRow, type WatchTone } from "@/lib/agon/watch-view";

const STATE_INK: Record<WatchTone, string> = {
  ok: "text-[color:var(--r2-ok)]", attention: "text-[color:var(--r2-attention)]", error: "text-[color:var(--r2-error)]",
  evidence: "text-[color:var(--r2-evidence)]", waiting: "text-[color:var(--r2-waiting)]",
};
const BACK = { href: "/work", label: "Back to My work" };

/// Settlement alerts for a set of markets. No frame draws this page; it follows the receipt and the answer cards.
export function WatchClient() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : null;
  const [data, setData] = useState<WatchApi | null>(null);
  const [error, setError] = useState<"not_found" | "unavailable" | null>(null);

  useEffect(() => {
    if (!id) return;
    let stopped = false;
    const load = async () => {
      try {
        const res = await fetch(`${STAGE_API_URL}/agon/agents/specialists/watch/${encodeURIComponent(id)}`, { cache: "no-store" });
        if (stopped) return;
        if (res.status === 404) { setError("not_found"); return; }
        if (!res.ok) throw new Error(String(res.status));
        setData((await res.json()) as WatchApi);
        setError(null);
      } catch {
        if (!stopped) setError("unavailable");
      }
    };
    void load();
    // The watcher checks every 2 minutes; the page follows.
    const timer = window.setInterval(() => void load(), 60_000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [id]);

  const view = data ? watchPageView(data, new Date()) : null;

  if (!view) {
    const missing = error === "not_found";
    return (
      <StageShell network={null}>
        <R2Page title={!error ? "Resolution Watch" : missing ? "No watch here" : "Watch unavailable"} back={BACK}>
          {!error ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading the watch.</p> : (
            <>
              <R2Notice tone={missing ? "attention" : "error"} role="alert" title={missing ? "No watch at this link" : "Agon could not be reached"}>
                {missing ? "Check the link from your hire." : "This page tries again every minute."}
              </R2Notice>
              <div className="mt-6"><R2Button href="/work">Go to My work <Arrow /></R2Button></div>
            </>
          )}
        </R2Page>
      </StageShell>
    );
  }

  return (
    <StageShell network={null}>
      <R2Page title="Resolution Watch" subtitle="Settlement alerts for the markets you follow." back={BACK} tag={view.ended ? "Ended" : "Active"}>
        {error ? <div className="mb-3"><R2Notice tone="attention" role="status" title="Could not refresh">You see the last update. This page tries again every minute.</R2Notice></div> : null}
        <R2Notice tone={view.notice.tone} title={view.notice.title}>{view.notice.body}</R2Notice>

        <R2Section id="markets-heading" title="Markets">
          <ul>{view.markets.map((m) => <li key={m.url}><MarketLink market={m} /></li>)}</ul>
        </R2Section>

        <R2Section id="alerts-heading" title="Alerts">
          {view.alerts.length === 0 ? (
            <p className="text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{view.ended ? "This watch sent no alerts." : "No alerts yet. You hear when a result is proposed, challenged or final, or the rules change."}</p>
          ) : (
            <ol>
              {view.alerts.map((a, i) => (
                <li key={i}><R2Row icon={<ExploreIcon name={a.icon} />} tone={a.tone} title={a.title} detail={<>{a.body}<span className="mt-1 block">{a.when}</span></>} /></li>
              ))}
            </ol>
          )}
        </R2Section>

        <div className="mt-8 grid gap-2">
          <R2Button href="/work">Go to My work <Arrow /></R2Button>
          {view.ended ? null : <R2Button variant="text" href="/account#deliveries">Choose where alerts go</R2Button>}
        </div>
      </R2Page>
    </StageShell>
  );
}

/// A market opens on its own site, so this row is a new-tab link and not an app link.
function MarketLink({ market: m }: { market: WatchMarketRow }) {
  return (
    <a href={m.url} target="_blank" rel="noreferrer" className="r2-press flex min-h-[72px] w-full items-center gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
      <IconTile tone={m.tone}><ExploreIcon name={m.icon} /></IconTile>
      <span className="min-w-0 flex-1 border-b border-[color:var(--r2-edge)] py-4">
        <span className="block break-words text-[16px] font-semibold leading-[22px] text-ink">{m.question}</span>
        <span className={`mt-0.5 block break-words text-[14px] font-medium leading-[20px] ${STATE_INK[m.tone]}`}>{m.state}</span>
        <span className="block break-words text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{m.detail}</span>
        <span className="sr-only">Opens in a new tab</span>
      </span>
      <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-[color:var(--r2-muted)]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 16 16.5 7.5M9 7.5h7.5V15" /></svg>
    </a>
  );
}
