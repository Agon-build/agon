"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ShopFrame, ShopIcon, ShopLoading } from "@/components/r2/ShopFrame";
import { Arrow, R2Button, R2Notice, R2Row } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import { addTestMoney, getMe, getShelf } from "@/lib/agon/shop-api";
import { balanceView, type ShopMe } from "@/lib/agon/shop-balance";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import { money } from "@/lib/agon/shop-r2";
import type { ShopCountry } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

/// R2 key "country": the shop balance in the buyer's money, and the country it is shown for.
export default function BalancePage() {
  const router = useRouter();
  const { me: session, loading } = useAuth();
  const [me, setMe] = useState<ShopMe | null>(null);
  const [countries, setCountries] = useState<ShopCountry[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !session) router.replace("/login?returnTo=%2Fshop%2Fbalance");
  }, [loading, session, router]);
  useEffect(() => {
    if (!session) return;
    getMe().then((m) => { if (!m.account || !m.country) router.replace("/shop/start?then=balance"); else setMe(m); })
      .catch((e: StageApiError) => setNote({ tone: "error", text: e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code) }));
    getShelf(null).then((s) => setCountries(s.countries)).catch(() => {});
  }, [session, router]);

  async function topUp() {
    setBusy(true);
    setNote(null);
    try {
      setMe(await addTestMoney());
      setNote({ tone: "ok", text: "Test money added." });
    } catch (err) {
      const e = err as StageApiError;
      setNote({ tone: "error", text: shopErrorText(e.serverMessage, e.code) });
    } finally {
      setBusy(false);
    }
  }

  const v = me ? balanceView(me) : null;
  const country = me?.country ? countries.find((c) => c.code === me.country) : null;
  const shown = me?.balance ? money(me.balance) : null;

  return (
    <ShopFrame title="Shop balance" subtitle={country ? `${country.name}  ·  Display currency ${country.currency}` : undefined} back={{ href: "/account", label: "Back to Account" }}>
      {!me && !note ? <ShopLoading /> : null}
      {me && v ? (
        <>
          <div className="mt-8">
            {shown
              ? <R2Notice tone="ok" title={`${shown} in test money`}>Local prices are estimates. Check the displayed rate before ordering.{v.detail ? <span className="mt-1 block text-[13px] text-[color:var(--r2-muted)]">{v.detail}</span> : null}</R2Notice>
              : <R2Notice tone="waiting" title="Balance not available right now">Check again in a minute. Your money is safe.</R2Notice>}
          </div>
          <div className="mt-6">
            <R2Row href="/shop/start?change=1&then=balance" icon={<ShopIcon name="globe" />} title="Country" detail={country?.name ?? me.country ?? ""} />
          </div>
        </>
      ) : null}
      {note ? <div className="mt-4"><R2Notice tone={note.tone} title={note.tone === "ok" ? "Done" : "That did not work"} role={note.tone === "error" ? "alert" : "status"}>{note.text}</R2Notice></div> : null}
      <div className="mt-10 grid gap-2">
        <R2Button href="/shop">See services <Arrow /></R2Button>
        {me ? <R2Button variant="text" onClick={() => void topUp()} busy={busy}>{busy ? "Adding" : "Add test money"}</R2Button> : null}
        <R2Button variant="text" href="/account">Back</R2Button>
      </div>
    </ShopFrame>
  );
}
