"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ShopChoice, ShopField, ShopFrame, ShopLoading } from "@/components/r2/ShopFrame";
import { Arrow, R2Button, R2Line, R2Notice } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import { getMe, getShelf, placeOrder } from "@/lib/agon/shop-api";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import { orderTotals, thingOf } from "@/lib/agon/shop-r2";
import type { ShopShelfService } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

const TEST_SERVICE: ShopShelfService = { key: "test-service", title: "Test order", youGet: "A fixed test result.", pay: "escrow", deliveryTime: "Within minutes", orderable: true, price: null, samplePrice: null };

/// R2 keys "order" (a sample first, then the full job) and "photos" (one payment).
/// The brief is written first; the order frame is the summary the buyer pays from.
export default function OrderPage() {
  const router = useRouter();
  const params = useParams<{ service: string }>();
  const key = decodeURIComponent(params.service ?? "");
  const { me, loading } = useAuth();
  const [service, setService] = useState<ShopShelfService | null | "missing">(null);
  const [brief, setBrief] = useState<Record<string, string>>({ length: "15", shape: "vertical", purpose: "brand" });
  const [step, setStep] = useState<"brief" | "summary">("brief");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const video = key === "brand-video";

  useEffect(() => {
    if (!loading && !me) router.replace(`/login?returnTo=${encodeURIComponent(`/shop/order/${key}`)}`);
  }, [loading, me, router, key]);
  useEffect(() => {
    if (!me) return;
    (async () => {
      try {
        const mine = await getMe();
        if (!mine.country) { router.replace("/shop/start"); return; }
        const shelf = await getShelf(mine.country);
        setService(shelf.services.find((s) => s.key === key) ?? (key === "test-service" ? TEST_SERVICE : "missing"));
      } catch (err) {
        const e = err as StageApiError;
        setError(e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code));
      }
    })();
  }, [me, key, router]);
  useEffect(() => { document.getElementById("shop-title")?.focus(); }, [step]);

  const set = (k: string) => (v: string) => setBrief((b) => ({ ...b, [k]: v }));

  async function pay() {
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = { name: brief.name ?? "", sells: brief.sells ?? "", details: brief.details ?? "" };
    if (video) Object.assign(body, { audience: brief.audience ?? "", purpose: brief.purpose, lengthSeconds: Number(brief.length), shape: brief.shape, line: brief.line ?? "" });
    try {
      const r = await placeOrder(key, body);
      router.push(`/shop/jobs/${encodeURIComponent(r.order.id)}`);
    } catch (err) {
      const e = err as StageApiError;
      setError(shopErrorText(e.serverMessage, e.code));
      setBusy(false);
    }
  }

  const s = service && service !== "missing" ? service : null;
  const back = { href: "/shop", label: "Back to services" };

  if (!s) {
    return (
      <ShopFrame title={service === "missing" ? "Orders closed" : "Loading"} titleId="shop-title" back={back}>
        {service === null && !error ? <ShopLoading /> : null}
        {service === "missing" ? <R2Notice tone="waiting" title="Not open yet">{SHOP_COPY.closed}</R2Notice> : null}
        {error ? <R2Notice tone="error" title="This did not load" role="alert">{error}</R2Notice> : null}
        <div className="mt-10"><R2Button variant="text" href="/shop">Back to services</R2Button></div>
      </ShopFrame>
    );
  }

  const totals = orderTotals(s);
  const open = s.orderable && (s.price !== null || s.key === "test-service");

  // Frame "photos": a one-payment service is shown with its single price.
  if (s.pay === "per-call" || !open) {
    return (
      <ShopFrame title={s.title} titleId="shop-title" subtitle={s.key === "product-photos" ? "Start with a clear photo of your product." : s.youGet} back={back}>
        <div className="mt-8">
          {open && totals.pay
            ? <R2Notice tone="waiting" title={`One payment  ·  ${totals.pay}`}>You pay for this task once. There&apos;s no separate sample or second payment.</R2Notice>
            : <R2Notice tone="waiting" title="Orders closed">{SHOP_COPY.closed}</R2Notice>}
        </div>
        <div className="mt-10 grid gap-2">
          <R2Button href="/shop">Back to services <Arrow /></R2Button>
          <R2Button variant="text" href="/shop">Back</R2Button>
        </div>
      </ShopFrame>
    );
  }

  const ready = Boolean((brief.name ?? "").trim() && (brief.sells ?? "").trim());

  if (step === "brief") {
    return (
      <ShopFrame title={s.title} titleId="shop-title" subtitle="Tell us about your business." back={back}>
        <form className="mt-8 grid gap-4" onSubmit={(e) => { e.preventDefault(); if (ready) setStep("summary"); }}>
          <ShopField id="b-name" label="Business name" value={brief.name ?? ""} onChange={set("name")} maxLength={120} required />
          <ShopField id="b-sells" label="What you sell" value={brief.sells ?? ""} onChange={set("sells")} maxLength={200} required />
          {video ? (
            <>
              <ShopField id="b-audience" label="Who it is for" value={brief.audience ?? ""} onChange={set("audience")} maxLength={200} />
              <ShopChoice legend={`What the ${thingOf(key)} is for`} name="purpose" value={brief.purpose!} onChange={set("purpose")} options={[{ value: "brand", label: "My brand" }, { value: "launch", label: "A launch" }, { value: "offer", label: "An offer" }]} />
              <ShopChoice legend="Length" name="length" value={brief.length!} onChange={set("length")} options={[{ value: "15", label: "15 seconds" }, { value: "30", label: "30 seconds" }]} />
              <ShopChoice legend="Shape" name="shape" value={brief.shape!} onChange={set("shape")} options={[{ value: "vertical", label: "Tall" }, { value: "square", label: "Square" }, { value: "wide", label: "Wide" }]} />
              <ShopField id="b-line" label="A line of text to show" value={brief.line ?? ""} onChange={set("line")} maxLength={80} />
            </>
          ) : null}
          <ShopField id="b-details" label="What should it show" value={brief.details ?? ""} onChange={set("details")} maxLength={1000} multiline />
          <div className="mt-6 grid gap-2">
            <R2Button type="submit" disabled={!ready}>Review order <Arrow /></R2Button>
            <R2Button variant="text" href="/shop">Cancel</R2Button>
          </div>
        </form>
      </ShopFrame>
    );
  }

  const summary = [brief.details?.trim(), brief.line?.trim() ? `End with \u201c${brief.line.trim()}\u201d.` : ""].filter(Boolean).join(" ");
  const subtitle = video ? `A ${brief.length}-second ${thingOf(key)} for ${brief.sells?.trim() || brief.name?.trim()}.` : s.youGet;

  return (
    <ShopFrame title={s.title} titleId="shop-title" subtitle={subtitle} back={{ onClick: () => setStep("brief"), label: "Back to the brief" }}>
      <div className="mt-8 rounded-[20px] bg-[color:var(--r2-soft)] p-5">
        <p className="text-[16px] font-semibold leading-[22px] text-ink">Your brief</p>
        <p className="mt-2 text-[15px] leading-[22px] text-ink">{summary || `${brief.name} sells ${brief.sells}.`}</p>
      </div>
      <dl className="mt-6">
        {totals.lines.map(([label, value]) => <R2Line key={label} label={label} value={value} />)}
        {totals.total ? <R2Line label={totals.total[0]} value={totals.total[1]} strong divider /> : null}
      </dl>
      <p className="mt-6 text-[16px] leading-[23px] text-[color:var(--r2-muted)]">The sample is a separate purchase. You decide whether to order the full {thingOf(key)}.</p>
      {error ? <div className="mt-4"><R2Notice tone="error" title="Nothing was charged" role="alert">{error}</R2Notice></div> : null}
      <div className="mt-10 grid gap-2">
        <R2Button onClick={() => void pay()} busy={busy}>{busy ? "Paying" : totals.pay ? `Pay ${totals.pay} for a sample` : "Order a sample"} <Arrow /></R2Button>
        <R2Button variant="text" href="/shop">Cancel</R2Button>
      </div>
    </ShopFrame>
  );
}
