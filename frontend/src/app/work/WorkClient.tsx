"use client";

import { useCallback, useEffect, useState } from "react";

import { LoginButton } from "@/components/pengu/LoginButton";
import { R2Button, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import { failedTitle, workView, type WorkItem, type WorkSource } from "@/lib/agon/my-work";
import { listRequests, type ModelRequestView } from "@/lib/agon/model-api";
import { listOrders } from "@/lib/agon/shop-api";
import type { ShopOrderView } from "@/lib/agon/shop-job";
import { getHistory, StageApiError } from "@/lib/agon/stage";
import type { HistoryItem } from "@/lib/agon/stage-types";

/// My work (R2 group 3): hires, Shop orders and model replies in one list. Each source loads on its own;
/// a failed source says so and is never shown as an empty list.
export function WorkClient() {
  const { me, loading } = useAuth();
  const [hires, setHires] = useState<WorkSource<HistoryItem>>({ kind: "loading" });
  const [orders, setOrders] = useState<WorkSource<ShopOrderView>>({ kind: "loading" });
  const [replies, setReplies] = useState<WorkSource<ModelRequestView>>({ kind: "loading" });
  // My work lists the latest hires; older ones are on the paged list in Account.
  const [moreHires, setMoreHires] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!me) return;
    let live = true;
    setHires({ kind: "loading" });
    setOrders({ kind: "loading" });
    setReplies({ kind: "loading" });
    getHistory(1, 50)
      .then((h) => { if (live) { setHires({ kind: "ready", items: h.items }); setMoreHires(h.hasMore); } })
      .catch(() => { if (live) setHires({ kind: "error" }); });
    listOrders()
      .then((r) => { if (live) setOrders({ kind: "ready", items: r.orders }); })
      // A closed Shop (404) is not a failure: it simply has nothing to add.
      .catch((e) => { if (live) setOrders(e instanceof StageApiError && e.status === 404 ? { kind: "off" } : { kind: "error" }); });
    listRequests()
      .then((r) => { if (live) setReplies({ kind: "ready", items: r.requests }); })
      .catch((e) => { if (live) setReplies(e instanceof StageApiError && e.status === 404 ? { kind: "off" } : { kind: "error" }); });
    return () => { live = false; };
  }, [me, attempt]);

  if (!me) {
    return (
      <R2Page title="My work" subtitle="Everything you started.">
        {loading ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Checking your sign-in.</p> : (
          <>
            <R2Notice tone="waiting" title="Sign in to see your work">Your hires, orders and replies show here once you sign in.</R2Notice>
            <div className="mt-6 flex justify-center"><LoginButton variant="r2" /></div>
          </>
        )}
      </R2Page>
    );
  }

  const view = workView(hires, orders, replies);
  return (
    <R2Page title="My work" subtitle="Everything you started, newest first.">
      {view.state === "loading" ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading your work.</p> : (
        <>
          {view.failed.length ? (
            <div className="mb-6">
              <R2Notice tone="attention" title={failedTitle(view.failed)} role="alert">
                Nothing has changed. Anything shown below loaded normally.
                <span className="mt-3 block"><button type="button" onClick={retry} className="inline-flex min-h-11 items-center font-semibold text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">Try again</button></span>
              </R2Notice>
            </div>
          ) : null}
          {view.empty ? (
            <div>
              <R2Notice tone="waiting" title="Nothing here yet">What you hire, order or ask a model shows here with its receipt.</R2Notice>
              <div className="mt-8 grid gap-2">
                <R2Button href="/">Hire an agent</R2Button>
                <R2Button variant="text" href="/agents">Explore agents</R2Button>
                {view.unpaid ? <R2Button variant="text" href="/account#hires">See unpaid prices</R2Button> : null}
              </div>
            </div>
          ) : (
            <>
              {view.review.length ? (
                <R2Section title="Needs your review" id="needs-review">
                  {view.review.map((i) => <Item key={i.id} item={i} />)}
                </R2Section>
              ) : null}
              {view.recent.length ? (
                <R2Section title="Recent" id="recent-work">
                  {view.recent.map((i) => <Item key={i.id} item={i} />)}
                </R2Section>
              ) : null}
              {moreHires || view.unpaid ? <div className="mt-6"><R2Button variant="text" href="/account#hires">See all hires</R2Button></div> : null}
            </>
          )}
        </>
      )}
    </R2Page>
  );
}

function Item({ item }: { item: WorkItem }) {
  const when = new Date(item.at);
  const date = Number.isNaN(when.getTime()) ? "" : when.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <R2Row
      href={item.href}
      tone={item.tone}
      icon={item.source === "shop" ? <BagIcon /> : item.source === "model" ? <LayersIcon /> : <SparkIcon />}
      title={item.title}
      detail={<>{item.status}{date ? <> · {date}</> : null}</>}
    />
  );
}

function BagIcon() {
  return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 8h14l-1 12H6Z" /><path d="M9 8a3 3 0 0 1 6 0" /></svg>;
}
function LayersIcon() {
  return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m12 3.5 8.5 4.5L12 12.5 3.5 8Z" /><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" /></svg>;
}
function SparkIcon() {
  return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3" /></svg>;
}
