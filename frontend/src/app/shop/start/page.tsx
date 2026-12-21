"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { ShopFrame, ShopLoading } from "@/components/r2/ShopFrame";
import { Arrow, R2Button, R2Notice } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import { getMe, getShelf, setCountry, startShop } from "@/lib/agon/shop-api";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import { currencyName } from "@/lib/agon/shop-r2";
import type { ShopCountry } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

/// R2 key "setup": the buyer picks the country whose money prices are shown in.
function Start() {
  const router = useRouter();
  const params = useSearchParams();
  const after = params.get("then") === "balance" ? "/shop/balance" : "/shop";
  const { me, loading } = useAuth();
  const [countries, setCountries] = useState<ShopCountry[] | null>(null);
  const [hasAccount, setHasAccount] = useState(false);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !me) router.replace("/login?returnTo=%2Fshop%2Fstart");
  }, [loading, me, router]);
  useEffect(() => {
    if (!me) return;
    (async () => {
      try {
        const [shelf, mine] = await Promise.all([getShelf(null), getMe().catch(() => null)]);
        setCountries(shelf.countries);
        setHasAccount(Boolean(mine?.account));
        setPick(mine?.country ?? shelf.countries[0]?.code ?? "");
      } catch (err) {
        const e = err as StageApiError;
        setMessage({ tone: "error", text: e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code) });
      }
    })();
  }, [me]);

  async function go() {
    if (!pick) return;
    setBusy(true);
    setMessage(null);
    try {
      if (hasAccount) {
        await setCountry(pick);
        router.push(after);
        return;
      }
      const r = await startShop(pick);
      if (r.grant.message && !r.grant.sent) {
        setMessage({ tone: "ok", text: r.grant.message });
        setTimeout(() => router.push(after), 2500);
      } else {
        router.push(after);
      }
    } catch (err) {
      const e = err as StageApiError;
      setMessage({ tone: "error", text: shopErrorText(e.serverMessage, e.code) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <ShopFrame title="Choose your country" subtitle="Prices use your preferred display currency." back={{ href: after, label: "Back" }}>
      {!countries && !message ? <ShopLoading /> : null}
      {countries ? (
        <fieldset className="mt-8">
          <legend className="sr-only">Country</legend>
          <div className="grid gap-3">
            {countries.map((c) => (
              <label key={c.code} className={`r2-press block cursor-pointer rounded-[20px] p-5 focus-within:ring-2 focus-within:ring-[color:var(--r2-action-focus)] ${pick === c.code ? "bg-[color:var(--r2-soft)] ring-1 ring-[color:var(--r2-stroke)]" : "border border-[color:var(--r2-edge)]"}`}>
                <input type="radio" name="country" value={c.code} checked={pick === c.code} onChange={() => setPick(c.code)} className="sr-only" />
                <span className="block text-[16px] font-semibold leading-[22px] text-ink">{c.name}  ·  {c.currency}</span>
                <span className="mt-2 block text-[15px] leading-[22px] text-ink">Your balance will be shown in {currencyName(c.currency)} when the rate is available.</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {message ? <div className="mt-4"><R2Notice tone={message.tone} title={message.tone === "ok" ? "Your country is set" : "That did not work"} role={message.tone === "error" ? "alert" : "status"}>{message.text}</R2Notice></div> : null}
      <div className="mt-10 grid gap-2">
        <R2Button onClick={() => void go()} disabled={!pick || !countries} busy={busy}>{busy ? "Saving" : "Continue"} <Arrow /></R2Button>
        <R2Button variant="text" href={after}>Back</R2Button>
      </div>
    </ShopFrame>
  );
}

export default function StartPage() {
  return <Suspense fallback={null}><Start /></Suspense>;
}
