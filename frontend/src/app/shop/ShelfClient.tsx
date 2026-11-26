"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { BracketedCell } from "@/components/redesign/BracketedCell";
import { TagButton } from "@/components/redesign/TagButton";
import { ShopNote, ShopShell } from "@/components/shop/ShopShell";
import { useAuth } from "@/hooks/useAuth";
import { getMe, getShelf, listOrders } from "@/lib/agon/shop-api";
import { balanceView, type ShopMe } from "@/lib/agon/shop-balance";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import { jobView, type ShopOrderView } from "@/lib/agon/shop-job";
import { shelfCards, type ShelfCard } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; cards: ShelfCard[]; me: ShopMe | null; orders: ShopOrderView[] };

export function ShelfClient() {
  const { me: session, loading: authLoading } = useAuth();
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    let live = true;
    (async () => {
      try {
        const me = session ? await getMe().catch(() => null) : null;
        const [shelf, orders] = await Promise.all([getShelf(me?.country ?? null), session ? listOrders().then((r) => r.orders).catch(() => []) : Promise.resolve([])]);
        if (live) setState({ kind: "ready", cards: shelfCards(shelf), me, orders });
      } catch (err) {
        const e = err as StageApiError;
        if (live) setState({ kind: "error", message: e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code) });
      }
    })();
    return () => { live = false; };
  }, [session, authLoading, attempt]);

  const needsCountry = state.kind === "ready" && session && (!state.me || balanceView(state.me).needsCountry);

  return (
    <ShopShell eyebrow={SHOP_COPY.shelfEyebrow} title={SHOP_COPY.shelfTitle} lead={SHOP_COPY.shelfLead}>
      {state.kind === "loading" ? <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-ink-3">{SHOP_COPY.loading}</p> : null}
      {state.kind === "error" ? (
        <div className="flex flex-col items-start gap-4">
          <ShopNote tone="err">{state.message}</ShopNote>
          <TagButton variant="ghost" size="sm" onClick={() => { setState({ kind: "loading" }); setAttempt((n) => n + 1); }}>{SHOP_COPY.retry}</TagButton>
        </div>
      ) : null}
      {state.kind === "ready" ? (
        <div className="flex flex-col gap-10">
          {!session ? <div><TagButton href="/login?returnTo=%2Fshop%2Fstart">{SHOP_COPY.signIn}</TagButton></div> : null}
          {needsCountry ? <div><TagButton href="/shop/start">{SHOP_COPY.startTitle}</TagButton></div> : null}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.cards.map((c) => (
              <li key={c.key} className="flex">
                <BracketedCell className="flex w-full flex-col gap-3">
                  <h2 className="text-[20px] font-semibold uppercase tracking-[-0.02em] text-ink">{c.title}</h2>
                  <p className="text-[15px] text-ink-2">{c.youGet}</p>
                  <dl className="mt-auto grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[12px]">
                    <dt className="uppercase tracking-[0.12em] text-ink-3">Price</dt>
                    <dd className="tabular-nums text-ink">{c.priceText}</dd>
                    {c.sampleText ? (<><dt className="uppercase tracking-[0.12em] text-ink-3">First</dt><dd className="tabular-nums text-ink">{c.sampleText}</dd></>) : null}
                    <dt className="uppercase tracking-[0.12em] text-ink-3">Time</dt>
                    <dd className="text-ink">{c.deliveryTime}</dd>
                  </dl>
                  {c.rateLine ? <p className="font-mono text-[11px] text-ink-3">{c.rateLine}</p> : null}
                  {c.action && session && !needsCountry ? <div><TagButton size="sm" href={c.action.href}>{c.action.label}</TagButton></div> : null}
                </BracketedCell>
              </li>
            ))}
          </ul>
          {session ? (
            <section aria-labelledby="orders-h">
              <h2 id="orders-h" className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-3">{SHOP_COPY.orders}</h2>
              {state.orders.length === 0 ? <p className="mt-3 text-[15px] text-ink-2">{SHOP_COPY.noOrders}</p> : (
                <ul className="mt-3 divide-y divide-[color:var(--hairline)] border-y border-[color:var(--hairline)]">
                  {state.orders.map((o) => (
                    <li key={o.id}>
                      <Link href={`/shop/jobs/${encodeURIComponent(o.id)}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-3 text-[15px] text-ink hover:text-accent">
                        <span>{state.cards.find((c) => c.key === o.service)?.title ?? "Order"}</span>
                        <span className="font-mono text-[12px] text-ink-2">{jobView(o).status}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </div>
      ) : null}
    </ShopShell>
  );
}
