"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { TagButton } from "@/components/redesign/TagButton";
import { ShopNote, ShopShell } from "@/components/shop/ShopShell";
import { useAuth } from "@/hooks/useAuth";
import { getShelf, startShop } from "@/lib/agon/shop-api";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import type { ShopCountry } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

export default function StartPage() {
  const router = useRouter();
  const { me, loading } = useAuth();
  const [countries, setCountries] = useState<ShopCountry[] | null>(null);
  const [pick, setPick] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !me) router.replace("/login?returnTo=%2Fshop%2Fstart");
  }, [loading, me, router]);
  useEffect(() => {
    getShelf(null).then((s) => setCountries(s.countries)).catch((e: StageApiError) => setMessage({ tone: "err", text: e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code) }));
  }, []);

  async function go() {
    if (!pick) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await startShop(pick);
      if (r.grant.message && !r.grant.sent) {
        setMessage({ tone: "ok", text: r.grant.message });
        setTimeout(() => router.push("/shop"), 2500);
      } else {
        router.push("/shop");
      }
    } catch (err) {
      const e = err as StageApiError;
      setMessage({ tone: "err", text: shopErrorText(e.serverMessage, e.code) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ShopShell title={SHOP_COPY.startTitle} lead={SHOP_COPY.startLead}>
      <div className="flex max-w-[420px] flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3">{SHOP_COPY.country}</span>
          <select
            className="min-h-11 border border-[color:var(--hairline-strong)] bg-canvas px-3 text-[16px] text-ink"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            disabled={!countries || busy}
          >
            <option value="">{countries ? "Choose" : SHOP_COPY.loading}</option>
            {(countries ?? []).map((c) => <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>)}
          </select>
        </label>
        <div><TagButton onClick={() => void go()} disabled={!pick || busy}>{busy ? SHOP_COPY.loading : SHOP_COPY.startButton}</TagButton></div>
        {message ? <ShopNote tone={message.tone}>{message.text}</ShopNote> : null}
      </div>
    </ShopShell>
  );
}
