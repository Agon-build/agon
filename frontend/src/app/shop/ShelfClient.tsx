"use client";

import { useEffect, useState } from "react";

import { ShopFrame, ShopIcon, ShopLoading } from "@/components/r2/ShopFrame";
import { Chevron, R2Button, R2Notice, R2Row } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import { getMe, getShelf } from "@/lib/agon/shop-api";
import type { ShopMe } from "@/lib/agon/shop-balance";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import { serviceRows, type ServiceRow } from "@/lib/agon/shop-r2";
import type { ShopCountry } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

type Load = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; rows: ServiceRow[]; me: ShopMe | null; countries: ShopCountry[] };

/// R2 key "services": every shop service, its price in the buyer's currency, closed ones marked.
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
        const shelf = await getShelf(me?.country ?? null);
        if (live) setState({ kind: "ready", rows: serviceRows(shelf.services), me, countries: shelf.countries });
      } catch (err) {
        const e = err as StageApiError;
        if (live) setState({ kind: "error", message: e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code) });
      }
    })();
    return () => { live = false; };
  }, [session, authLoading, attempt]);

  const ready = state.kind === "ready" ? state : null;
  const needsCountry = Boolean(ready && session && (!ready.me?.account || !ready.me.country));
  const currency = ready?.me?.country ? ready.countries.find((c) => c.code === ready.me!.country)?.currency : null;

  return (
    <ShopFrame title="Business services" subtitle={currency ? `Prices in ${currency}  ·  Test money only` : "Test money only"} back={{ href: "/", label: "Back to Home" }}>
      {state.kind === "loading" ? <ShopLoading /> : null}
      {state.kind === "error" ? (
        <div className="grid gap-4">
          <R2Notice tone="error" title="Services did not load" role="alert">{state.message}</R2Notice>
          <R2Button variant="text" onClick={() => { setState({ kind: "loading" }); setAttempt((n) => n + 1); }}>Try again</R2Button>
        </div>
      ) : null}
      {ready ? (
        <>
          <ul className="mt-2">
            {ready.rows.map((r) => {
              const href = r.href && needsCountry ? "/shop/start" : r.href;
              return (
                <li key={r.key}>
                  <R2Row href={href ?? undefined} icon={<ShopIcon name={r.icon} />} tone={href ? "attention" : "waiting"} title={r.title} detail={r.detail}
                    trailing={href ? <span className="flex items-center gap-2"><span className="r2-num text-[15px] font-semibold text-ink">{r.price}</span><Chevron /></span> : <span className="w-5" />} />
                </li>
              );
            })}
          </ul>
          <div className="mt-8 grid gap-2">
            {!session ? <R2Button href="/login?returnTo=%2Fshop%2Fstart">Sign in to order</R2Button> : null}
            {session ? <R2Button variant="text" href="/shop/start?change=1">{needsCountry ? "Choose your country" : "Change country"}</R2Button> : null}
          </div>
        </>
      ) : null}
    </ShopFrame>
  );
}
