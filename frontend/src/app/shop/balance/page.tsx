"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { BracketedCell } from "@/components/redesign/BracketedCell";
import { TagButton } from "@/components/redesign/TagButton";
import { ShopNote, ShopShell } from "@/components/shop/ShopShell";
import { useAuth } from "@/hooks/useAuth";
import { addTestMoney, getMe, getShelf, setCountry } from "@/lib/agon/shop-api";
import { balanceView, type ShopMe } from "@/lib/agon/shop-balance";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import type { ShopCountry } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

export default function BalancePage() {
  const router = useRouter();
  const { me: session, loading } = useAuth();
  const [me, setMe] = useState<ShopMe | null>(null);
  const [countries, setCountries] = useState<ShopCountry[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !session) router.replace("/login?returnTo=%2Fshop%2Fbalance");
  }, [loading, session, router]);
  useEffect(() => {
    if (!session) return;
    getMe().then((m) => { if (!m.account || !m.country) router.replace("/shop/start"); else setMe(m); })
      .catch((e: StageApiError) => setNote({ tone: "err", text: e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code) }));
    getShelf(null).then((s) => setCountries(s.countries)).catch(() => {});
  }, [session, router]);

  async function act(fn: () => Promise<ShopMe>, done?: string) {
    setBusy(true);
    setNote(null);
    try {
      setMe(await fn());
      if (done) setNote({ tone: "ok", text: done });
    } catch (err) {
      const e = err as StageApiError;
      setNote({ tone: "err", text: shopErrorText(e.serverMessage, e.code) });
    } finally {
      setBusy(false);
    }
  }

  const v = me ? balanceView(me) : null;

  return (
    <ShopShell title={SHOP_COPY.balance}>
      {!me && !note ? <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-ink-3">{SHOP_COPY.loading}</p> : null}
      {me && v ? (
        <div className="flex max-w-[560px] flex-col gap-6">
          <BracketedCell className="flex flex-col gap-2">
            <p className="font-mono text-[32px] tabular-nums text-ink">{v.balanceText}</p>
            {v.detail ? <p className="font-mono text-[11px] text-ink-3">{v.detail}</p> : null}
          </BracketedCell>
          <div><TagButton disabled={busy} onClick={() => void act(addTestMoney, "Test money added.")}>{SHOP_COPY.addTestMoney}</TagButton></div>
          <label className="flex max-w-[320px] flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3">{SHOP_COPY.changeCountry}</span>
            <select className="min-h-11 border border-[color:var(--hairline-strong)] bg-canvas px-3 text-[16px] text-ink" value={me.country ?? ""} disabled={busy} onChange={(e) => void act(() => setCountry(e.target.value))}>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>)}
            </select>
          </label>
          <p className="text-[14px] text-ink-2">Orders you already placed keep the currency they were priced in.</p>
        </div>
      ) : null}
      {note ? <div className="mt-4"><ShopNote tone={note.tone}>{note.text}</ShopNote></div> : null}
    </ShopShell>
  );
}
