"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { TagButton } from "@/components/redesign/TagButton";
import { ShopNote, ShopShell } from "@/components/shop/ShopShell";
import { useAuth } from "@/hooks/useAuth";
import { getMe, getShelf, placeOrder } from "@/lib/agon/shop-api";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import { moneyText, type ShopShelfService } from "@/lib/agon/shop-shelf";
import { StageApiError } from "@/lib/agon/stage";

const input = "min-h-11 w-full border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 text-[16px] text-ink";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3">{label}</span>
      {children}
    </label>
  );
}

export default function OrderPage() {
  const router = useRouter();
  const params = useParams<{ service: string }>();
  const key = decodeURIComponent(params.service ?? "");
  const { me, loading } = useAuth();
  const [service, setService] = useState<ShopShelfService | null | "missing">(null);
  const [brief, setBrief] = useState<Record<string, string>>({ length: "15", shape: "vertical", purpose: "brand" });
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
        const found = shelf.services.find((s) => s.key === key);
        setService(found ?? (key === "test-service" ? { key, title: "Test order", youGet: "A fixed test result.", pay: "escrow", deliveryTime: "Within minutes", orderable: true, price: null, samplePrice: null } : "missing"));
      } catch (err) {
        const e = err as StageApiError;
        setError(e.status === 404 ? SHOP_COPY.closed : shopErrorText(e.serverMessage, e.code));
      }
    })();
  }, [me, key, router]);

  const set = (k: string) => (e: { target: { value: string } }) => setBrief((b) => ({ ...b, [k]: e.target.value }));

  async function submit() {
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

  const title = service && service !== "missing" ? service.title : SHOP_COPY.briefTitle;
  const pay = service && service !== "missing" ? (service.pay === "escrow" ? moneyText(service.samplePrice) : moneyText(service.price)) : null;
  const ready = Boolean((brief.name ?? "").trim() && (brief.sells ?? "").trim());

  return (
    <ShopShell title={title} lead={SHOP_COPY.briefTitle}>
      {service === null && !error ? <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-ink-3">{SHOP_COPY.loading}</p> : null}
      {service === "missing" || (service && !service.orderable) ? <ShopNote tone="warn">{SHOP_COPY.closed}</ShopNote> : null}
      {service && service !== "missing" && service.orderable ? (
        <form className="flex max-w-[560px] flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void submit(); }}>
          <Field label="Business name"><input className={input} value={brief.name ?? ""} onChange={set("name")} maxLength={120} required /></Field>
          <Field label="What you sell"><input className={input} value={brief.sells ?? ""} onChange={set("sells")} maxLength={200} required /></Field>
          {video ? (
            <>
              <Field label="Who it is for"><input className={input} value={brief.audience ?? ""} onChange={set("audience")} maxLength={200} /></Field>
              <Field label="What the video is for">
                <select className={input} value={brief.purpose} onChange={set("purpose")}>
                  <option value="brand">Show my brand</option>
                  <option value="launch">Launch something new</option>
                  <option value="offer">Promote an offer</option>
                </select>
              </Field>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="Length">
                  <select className={input} value={brief.length} onChange={set("length")}>
                    <option value="15">15 seconds</option>
                    <option value="30">30 seconds</option>
                  </select>
                </Field>
                <Field label="Shape">
                  <select className={input} value={brief.shape} onChange={set("shape")}>
                    <option value="vertical">Tall, for phones</option>
                    <option value="square">Square</option>
                    <option value="wide">Wide</option>
                  </select>
                </Field>
              </div>
              <Field label="A line of text to show (optional)"><input className={input} value={brief.line ?? ""} onChange={set("line")} maxLength={80} /></Field>
            </>
          ) : null}
          <Field label="Anything else"><textarea className={`${input} min-h-[110px]`} value={brief.details ?? ""} onChange={set("details")} maxLength={1000} /></Field>
          <div className="flex flex-wrap items-center gap-4">
            <TagButton type="submit" disabled={!ready || busy}>{busy ? SHOP_COPY.loading : pay ? `${SHOP_COPY.pay} ${pay}` : SHOP_COPY.order}</TagButton>
            {service.pay === "escrow" ? <span className="text-[14px] text-ink-2">You pay for a sample first. The full price is held only after you approve it.</span> : null}
          </div>
          {error ? <ShopNote tone="err">{error}</ShopNote> : null}
        </form>
      ) : null}
      {error && !(service && service !== "missing" && service.orderable) ? <ShopNote tone="err">{error}</ShopNote> : null}
    </ShopShell>
  );
}
