"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { BracketedCell } from "@/components/redesign/BracketedCell";
import { TagButton } from "@/components/redesign/TagButton";
import { ShopNote, ShopShell } from "@/components/shop/ShopShell";
import { useAuth } from "@/hooks/useAuth";
import { acceptOrder, changeOrder, getOrder, holdOrder, rejectOrder } from "@/lib/agon/shop-api";
import { SHOP_COPY, shopErrorText } from "@/lib/agon/shop-copy";
import { jobView, type ShopOrderView } from "@/lib/agon/shop-job";
import { StageApiError } from "@/lib/agon/stage";

const money = (o: ShopOrderView) => (o.price.currency === "USD" ? `${o.price.amount.toFixed(2)} USD` : `${new Intl.NumberFormat("en-US").format(o.price.amount)} ${o.price.currency}`);

export default function JobPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id ?? "");
  const { me, loading } = useAuth();
  const [order, setOrder] = useState<ShopOrderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<"change" | "reject" | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!loading && !me) router.replace(`/login?returnTo=${encodeURIComponent(`/shop/jobs/${id}`)}`);
  }, [loading, me, router, id]);

  const load = useCallback(async () => {
    try {
      setOrder((await getOrder(id)).order);
      setError(null);
    } catch (err) {
      const e = err as StageApiError;
      setError(shopErrorText(e.serverMessage, e.code));
    }
  }, [id]);

  useEffect(() => {
    if (!me) return;
    void load();
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 10_000);
    return () => clearInterval(t);
  }, [me, load]);

  async function run(name: string, fn: () => Promise<{ order: ShopOrderView }>) {
    setBusy(name);
    setError(null);
    try {
      setOrder((await fn()).order);
      setOpen(null);
      setNote("");
    } catch (err) {
      const e = err as StageApiError;
      setError(shopErrorText(e.serverMessage, e.code));
    } finally {
      setBusy(null);
    }
  }

  const v = order ? jobView(order) : null;

  return (
    <ShopShell eyebrow={v?.status} title={order ? (order.service === "test-service" ? "Test order" : order.service.replace(/-/g, " ")) : SHOP_COPY.loading}>
      {!order && !error ? <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-ink-3">{SHOP_COPY.loading}</p> : null}
      {order && v ? (
        <div className="flex max-w-[720px] flex-col gap-8">
          <ol className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-[0.14em]" aria-label="Order steps">
            {v.steps.map((s) => (
              <li key={s.key} className={s.status === "current" ? "text-accent" : s.status === "done" ? "text-ink" : "text-ink-3"} aria-current={s.status === "current" ? "step" : undefined}>
                {s.label}
              </li>
            ))}
          </ol>
          <BracketedCell className="flex flex-col gap-3">
            <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-ink-3">Price</p>
            <p className="font-mono text-[24px] tabular-nums text-ink">{money(order)}</p>
            {v.heldLine ? <ShopNote>{v.heldLine}</ShopNote> : null}
            {v.deadlineLine ? <ShopNote tone="warn">{v.deadlineLine}</ShopNote> : null}
            {v.refundLine ? <ShopNote tone="warn">{v.refundLine}</ShopNote> : null}
            {order.changeNote ? <ShopNote>Your change: {order.changeNote}</ShopNote> : null}
          </BracketedCell>

          {v.actions.length > 0 ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-3">
                {v.actions.includes("pay") ? <TagButton disabled={busy !== null} onClick={() => void run("pay", () => holdOrder(order.id, "approved"))}>{busy === "pay" ? SHOP_COPY.loading : `${SHOP_COPY.payAndStart} ${money(order)}`}</TagButton> : null}
                {v.actions.includes("accept") ? <TagButton disabled={busy !== null} onClick={() => void run("accept", () => acceptOrder(order.id))}>{busy === "accept" ? SHOP_COPY.loading : SHOP_COPY.accept}</TagButton> : null}
                {v.actions.includes("change") ? <TagButton variant="ghost" disabled={busy !== null} onClick={() => setOpen(open === "change" ? null : "change")}>{SHOP_COPY.askChange}</TagButton> : null}
                {v.actions.includes("reject") ? <TagButton variant="ghost" disabled={busy !== null} onClick={() => setOpen(open === "reject" ? null : "reject")}>{SHOP_COPY.reject}</TagButton> : null}
              </div>
              {open ? (
                <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!note.trim()) return; void run(open, () => (open === "change" ? changeOrder(order.id, note) : rejectOrder(order.id, note))); }}>
                  <label className="flex flex-col gap-2">
                    <span className="text-[14px] text-ink-2">{open === "change" ? SHOP_COPY.changeHint : SHOP_COPY.rejectHint}</span>
                    <textarea className="min-h-[110px] w-full border border-[color:var(--hairline-strong)] bg-canvas px-3 py-2 text-[16px] text-ink" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
                  </label>
                  <div><TagButton type="submit" disabled={busy !== null || !note.trim()}>{busy ? SHOP_COPY.loading : open === "change" ? SHOP_COPY.sendChange : SHOP_COPY.sendReject}</TagButton></div>
                </form>
              ) : null}
            </div>
          ) : null}
          {error ? <ShopNote tone="err">{error}</ShopNote> : null}
        </div>
      ) : null}
      {!order && error ? <ShopNote tone="err">{error}</ShopNote> : null}
    </ShopShell>
  );
}
