"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ShopField, ShopFrame, ShopLoading, ShopPreviewCard } from "@/components/r2/ShopFrame";
import { Arrow, R2Button, R2Line, R2Notice } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import { acceptOrder, changeOrder, getOrder, getShelf, holdOrder, rejectOrder } from "@/lib/agon/shop-api";
import { shopErrorText } from "@/lib/agon/shop-copy";
import type { ShopOrderView } from "@/lib/agon/shop-job";
import { cardText, jobScreen, money, sampleMoney, thingOf, when } from "@/lib/agon/shop-r2";
import { StageApiError } from "@/lib/agon/stage";

const REVIEW_HOURS = 72; // SHOP_REVIEW_HOURS on the server
type View = "main" | "hold" | "accept" | "change" | "reject" | "missing";

/// R2 keys sample, hold, working, review, missing, accept, accepted, change, requested,
/// reject, rejected, dispute and refund: one order, one screen per step.
export default function JobPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id ?? "");
  const { me, loading } = useAuth();
  const [order, setOrder] = useState<ShopOrderView | null>(null);
  const [service, setService] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>("main");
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
  }, [me, load]);
  const serviceKey = order?.service;
  useEffect(() => {
    if (!serviceKey) return;
    getShelf(null).then((s) => { const x = s.services.find((v) => v.key === serviceKey); setService(x?.title ?? null); setDelivery(x?.deliveryTime ?? null); }).catch(() => {});
  }, [serviceKey]);

  const screen = order ? jobScreen(order, service ?? (order.service === "test-service" ? "Test order" : order.service.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase()))) : null;

  useEffect(() => {
    if (!me || !screen?.live) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 10_000);
    return () => clearInterval(t);
  }, [me, screen?.live, load]);
  useEffect(() => { document.getElementById("shop-title")?.focus(); }, [view, screen?.key]);

  async function run(fn: () => Promise<{ order: ShopOrderView }>) {
    setBusy(true);
    setError(null);
    try {
      setOrder((await fn()).order);
      setView("main");
      setNote("");
    } catch (err) {
      const e = err as StageApiError;
      setError(shopErrorText(e.serverMessage, e.code));
    } finally {
      setBusy(false);
    }
  }

  const work = { href: "/work", label: "Back to My work" };
  const failure = error ? <div className="mt-4"><R2Notice tone="error" title="That did not go through" role="alert">{error}</R2Notice></div> : null;

  if (!order || !screen) {
    return (
      <ShopFrame title={error ? "Order not found" : "Loading"} titleId="shop-title" back={work}>
        {error ? <R2Notice tone="error" title="This order did not load" role="alert">{error}</R2Notice> : <ShopLoading />}
        <div className="mt-10"><R2Button variant="text" href="/work">Go to My work</R2Button></div>
      </ShopFrame>
    );
  }

  const name = screen.subtitle.split("  ·  ")[0]!;
  const price = money(order.price)!;
  const thing = thingOf(order.service);
  const card = cardText(order);
  const toMain = { onClick: () => { setView("main"); setNote(""); setError(null); }, label: "Back" };
  const preview = screen.preview
    ? <ShopPreviewCard headline={card.headline} label={card.label} href={screen.preview.url} action={`Open the ${screen.key === "sample" ? "sample" : thing}`} />
    : <ShopPreviewCard headline={card.headline} label={card.label} onClick={() => setView("missing")} action={`Open the ${screen.key === "sample" ? "sample" : thing}`} />;

  // Frame "missing": the file cannot be opened, so nothing is offered for acceptance.
  if (view === "missing" || screen.key === "missing") {
    const review = when(order.reviewDeadline);
    return (
      <ShopFrame title="Preview unavailable" titleId="shop-title" subtitle={`${name}  ·  Check the deadline`} back={view === "missing" ? toMain : work}>
        <div className="mt-8">
          <R2Notice tone="attention" title="We couldn't open the file">
            {review && order.state === "delivered" ? `The review deadline may still apply: ${review}. ` : "The review deadline may still apply. "}Contact support now. Do not accept unseen work.
          </R2Notice>
        </div>
        <div className="mt-10 grid gap-2">
          <R2Button href={`/support?ref=${encodeURIComponent(id)}`}>Contact support <Arrow /></R2Button>
          <R2Button variant="text" href="/work">Go to My work</R2Button>
        </div>
      </ShopFrame>
    );
  }

  if (view === "hold" && screen.canHold) {
    const length = typeof order.brief.lengthSeconds === "number" ? `${order.brief.lengthSeconds} seconds` : null;
    return (
      <ShopFrame title="Confirm full order" titleId="shop-title" subtitle={length ? `${name}  ·  ${length}` : name} back={toMain}>
        <div className="mt-8"><R2Notice tone="attention" title={`${price} will be held`}>The seller gets paid when you accept or when the review period ends. Reject on time to request your money back.</R2Notice></div>
        <dl className="mt-6">
          <R2Line label="Delivery due" value={when(new Date(Date.now() + REVIEW_HOURS * 3_600_000).toISOString())} />
          <R2Line label="Review period" value={`${REVIEW_HOURS} hours`} />
        </dl>
        <p className="mt-6 text-[16px] leading-[23px] text-[color:var(--r2-muted)]">If the work never arrives, the held amount comes back to you.</p>
        {failure}
        <div className="mt-10 grid gap-2">
          <R2Button onClick={() => void run(() => holdOrder(order.id, "approved"))} busy={busy}>{busy ? "Holding" : `Hold ${price}`} <Arrow /></R2Button>
          <R2Button variant="text" onClick={toMain.onClick}>Cancel</R2Button>
        </div>
      </ShopFrame>
    );
  }

  if (view === "accept" && screen.canAccept) {
    const escrow = order.pay === "escrow";
    return (
      <ShopFrame title={escrow ? "Pay the seller?" : "Finish this order?"} titleId="shop-title" subtitle={`${name}  ·  Final delivery`} back={toMain}>
        <div className="mt-8">
          <R2Notice tone="attention" title="This finishes the order">
            {escrow ? `You'll release the held ${price} to the seller. You can't ask for another change after accepting.` : `You already paid ${price}. Nothing more is charged.`}
          </R2Notice>
        </div>
        <dl className="mt-6">
          <R2Line label={escrow ? "Held amount" : "Paid"} value={price} strong />
          <R2Line label="New charge" value={money({ amount: 0, currency: order.price.currency })} />
        </dl>
        {failure}
        <div className="mt-10 grid gap-2">
          <R2Button onClick={() => void run(() => acceptOrder(order.id))} busy={busy}>{busy ? "Releasing" : escrow ? `Accept and release ${price}` : "Finish order"} <Arrow /></R2Button>
          <R2Button variant="text" onClick={toMain.onClick}>Back to the {thing}</R2Button>
        </div>
      </ShopFrame>
    );
  }

  if (view === "change" && screen.canChange) {
    return (
      <ShopFrame title="Ask for a change" titleId="shop-title" subtitle={`${name}  ·  One change available`} back={toMain}>
        <form className="mt-8" onSubmit={(e) => { e.preventDefault(); if (note.trim()) void run(() => changeOrder(order.id, note)); }}>
          <ShopField id="change-note" label="What should change?" value={note} onChange={setNote} maxLength={1000} multiline required />
          {failure}
          <div className="mt-10 grid gap-2">
            <R2Button type="submit" disabled={!note.trim()} busy={busy}>{busy ? "Sending" : "Send request"} <Arrow /></R2Button>
            <R2Button variant="text" onClick={toMain.onClick}>Back</R2Button>
          </div>
        </form>
      </ShopFrame>
    );
  }

  if (view === "reject" && screen.canReject) {
    return (
      <ShopFrame title="Reject this delivery?" titleId="shop-title" subtitle={`${name}  ·  ${price} held`} back={toMain}>
        <div className="mt-8"><R2Notice tone="attention" title="The refund takes time">The seller can dispute the rejection. The money stays held while a dispute is reviewed.</R2Notice></div>
        <form className="mt-6" onSubmit={(e) => { e.preventDefault(); if (note.trim()) void run(() => rejectOrder(order.id, note)); }}>
          <ShopField id="reject-reason" label="Reason for rejection" value={note} onChange={setNote} maxLength={1000} multiline required />
          {failure}
          <div className="mt-10 grid gap-2">
            <R2Button type="submit" disabled={!note.trim()} busy={busy}>{busy ? "Rejecting" : "Confirm rejection"} <Arrow /></R2Button>
            <R2Button variant="text" onClick={toMain.onClick}>Back</R2Button>
          </div>
        </form>
      </ShopFrame>
    );
  }

  const sample = sampleMoney(order);

  return (
    <ShopFrame title={screen.title} titleId="shop-title" subtitle={screen.subtitle} back={screen.key === "sample" ? { href: "/shop", label: "Back to services" } : work}>
      {screen.key === "sample" ? (
        <>
          <div className="mt-8">{preview}</div>
          <dl className="mt-6">
            {sample ? <R2Line label="Paid for sample" value={sample} /> : null}
            <R2Line label="Hold for full job" value={price} strong />
          </dl>
          <p className="mt-4 text-[16px] leading-[23px] text-[color:var(--r2-muted)]">{delivery ? `${/^within /i.test(delivery) ? delivery.replace(/^within /i, "Due in ") : `Due ${delivery.toLowerCase()}`}. ` : ""}You can request one change or reject the delivery before the review deadline.</p>
          {failure}
          <div className="mt-10 grid gap-2">
            <R2Button onClick={() => setView("hold")}>Review full order <Arrow /></R2Button>
            <R2Button variant="text" href="/work">Decide later</R2Button>
          </div>
        </>
      ) : screen.key === "review" ? (
        <>
          <div className="mt-8">{preview}</div>
          {screen.notice ? <div className="mt-6"><R2Notice tone={screen.notice.tone} title={screen.notice.title}>{screen.notice.body}</R2Notice></div> : null}
          {failure}
          <div className="mt-8 grid gap-2">
            <R2Button onClick={() => setView("accept")}>{order.pay === "escrow" ? "Review payment release" : "Finish order"} <Arrow /></R2Button>
            {screen.canChange ? <R2Button variant="text" onClick={() => setView("change")}>Ask for one change</R2Button> : null}
            {screen.canReject ? <R2Button variant="text" onClick={() => setView("reject")}>Reject this delivery</R2Button> : null}
          </div>
        </>
      ) : (
        <>
          {screen.notice ? <div className="mt-8"><R2Notice tone={screen.notice.tone} title={screen.notice.title} role={screen.notice.tone === "error" ? "alert" : undefined}>{screen.notice.body}</R2Notice></div> : null}
          {failure}
          <div className="mt-10 grid gap-2">
            <Primary k={screen.key} id={id} reload={() => void load()} />
            <R2Button variant="text" href="/work">Back</R2Button>
          </div>
        </>
      )}
    </ShopFrame>
  );
}

/// The main button each waiting or finished screen carries in its frame.
function Primary({ k, id, reload }: { k: string; id: string; reload: () => void }) {
  switch (k) {
    case "working": return <R2Button onClick={reload}>Check delivery <Arrow /></R2Button>;
    case "making-sample":
    case "holding": return <R2Button onClick={reload}>Check again <Arrow /></R2Button>;
    case "refund-pending": return <R2Button onClick={reload}>Check refund status <Arrow /></R2Button>;
    case "dispute": return <R2Button href={`/support?ref=${encodeURIComponent(id)}`}>Get help <Arrow /></R2Button>;
    case "refunded": return <R2Button href="/shop/balance">View shop balance <Arrow /></R2Button>;
    case "failed":
    case "not-paid": return <R2Button href="/shop">Back to services <Arrow /></R2Button>;
    default: return <R2Button href="/work">My work <Arrow /></R2Button>;
  }
}
