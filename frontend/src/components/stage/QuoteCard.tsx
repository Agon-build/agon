import { FoldedFan } from "@/components/r2/HomeChoices";
import { Arrow, R2Button, R2Figure, R2Line, R2Notice } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { unitFor } from "@/lib/agon/explore-r2";
import { feeLine, moneyLine } from "@/lib/agon/hire-layout";
import type { AskResponse } from "@/lib/agon/stage-types";
import { hasFee, inputRows } from "@/lib/agon/route-view";
import { OUTSIDE_PAYMENT_NOTE } from "@/lib/agon/stage-copy";

type Quote = Extract<AskResponse, { ok: true }>;
const path = (url: string) => { try { const u = new URL(url); return `${u.pathname}${u.search}`; } catch { return url; } };
const clock = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : `${d.toISOString().slice(11, 16)} UTC`; };

/// R2 keys "pay" (frame 41:2015) and "expired" (41:4605). The exact terms for one hire.
/// Within the per-hire limit one press pays; over it, the payment is approved once in the browser.
export function QuoteCard({ quote, nowMs, paying, direct = false, available = null, onPay, onCancel, onRefresh, cancelLabel = "Cancel" }: {
  quote: Quote; nowMs: number; paying: boolean; direct?: boolean; available?: string | null;
  onPay: () => void; onCancel: () => void; onRefresh?: () => void; cancelLabel?: string;
}) {
  const expired = Date.parse(quote.expiresAt) <= nowMs;
  const routed = quote.input !== undefined;
  const total = quote.total ?? quote.amount;
  const unit = unitFor(quote.network);
  const { show: n, lines, exact } = useMoney();
  const split = lines([quote.amount, quote.fee ?? "0"], total);
  const paid = split.total;
  const charge = exact("You pay exactly", total);
  const money = moneyLine(quote.network) ?? (quote.testnet ? "Test money" : "Real money");
  const approval = quote.step !== "confirm_code";
  const until = clock(quote.expiresAt);

  if (expired && !paying) {
    return (
      <section aria-labelledby="quote-heading" className="stage-print">
        <h2 id="quote-heading" className="text-[24px] font-bold leading-[30px] text-ink">Price expired</h2>
        <p className="mt-2 text-[15px] text-[color:var(--r2-muted)]">No payment was made.</p>
        <div className="mt-5"><R2Notice tone="attention" title="Check the new price" role="status">Your request is still here. Review the updated fee and total before paying.</R2Notice></div>
        <div className="mt-6 grid gap-2">
          <R2Button onClick={onRefresh ?? onCancel}>Refresh price <Arrow /></R2Button>
          <R2Button variant="text" onClick={onCancel}>{cancelLabel}</R2Button>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="quote-heading" className="stage-print">
      <h2 id="quote-heading" className="text-[24px] font-bold leading-[30px] text-ink">{approval ? "Needs your approval" : "Review payment"}</h2>
      <p className="mt-2 break-words text-[15px] leading-[22px] text-[color:var(--r2-muted)]">
        {routed ? `${quote.providerLabel} will do this request.` : `${quote.providerLabel} will forecast this.`}
      </p>

      <div className="mt-5 flex items-center justify-between gap-3 rounded-[20px] bg-[color:var(--r2-soft)] p-5">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] text-ink">Total for one answer</p>
          <R2Figure value={paid} unit={unit} className="mt-1" />
        </div>
        <FoldedFan className="h-[68px] w-[92px] shrink-0" />
      </div>

      <dl className="mt-4">
        {/* With no fee the price is the total above, so it shows once. */}
        {hasFee(quote.fee) ? <R2Line label={quote.providerLabel} value={split.parts[0]} /> : null}
        {quote.fee !== undefined ? <R2Line label="Agon fee" value={direct && !hasFee(quote.fee) ? feeLine(true, quote.fee, n) : hasFee(quote.fee) ? split.parts[1] : "None"} /> : null}
        {available !== null ? <R2Line label="Available" value={`${n(available)} ${unit}`} divider /> : null}
      </dl>
      {charge ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{charge}</p> : null}

      {routed && !approval && inputRows(quote.input ?? {}).length > 0 ? (
        <details className="mt-3 rounded-[16px] bg-[color:var(--r2-soft)] px-4 py-3">
          <summary className="min-h-11 cursor-pointer py-2.5 text-[15px] font-medium text-ink">What is sent</summary>
          <ul className="mt-2 grid gap-2">
            {inputRows(quote.input ?? {}).map((r) => (
              <li key={r.label} className="min-w-0">
                <span className="block text-[13px] text-[color:var(--r2-muted)]">{r.label}</span>
                <span className="block break-words text-[14px] text-ink">{r.value}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {!routed && !approval ? (
        <ul className="mt-3 grid gap-1 text-[15px] leading-[22px] text-ink">
          <li>Buys the live market and a spot price from data sellers.</li>
          <li>Hires one of Agon&apos;s Season 1 forecasters it can afford, after haggling.</li>
          <li>Refunds you automatically if nothing can be delivered.</li>
        </ul>
      ) : null}

      <p className="mt-4 text-[15px] leading-[22px] text-ink">Paid from your agent wallet in {money.charAt(0).toLowerCase()}{money.slice(1)}. You&apos;ll find the answer and receipt in My work.</p>
      {hasFee(quote.fee) ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Agon&apos;s fees go out together once they reach {n("0.10")}.</p> : null}
      {routed && quote.source === "circle" ? <p className="mt-2 text-[15px] leading-[22px] text-ink">{OUTSIDE_PAYMENT_NOTE}</p> : null}
      {!quote.testnet ? <p className="mt-2 text-[15px] font-semibold text-ink">This is real money. Every payment shows on your receipt.</p> : null}
      {until ? <p className="mt-2 text-[13px] font-medium text-ink">Price valid until {until}</p> : null}

      {approval ? (
        <div className="mt-6 grid gap-2">
          <R2Notice tone="attention" title={`${paid} ${unit} is over your per-hire limit`}>Approve this one payment in your browser. Your limit stays as it is.</R2Notice>
          <div className="mt-4"><R2Button href={path(quote.approvalUrl)}>{`Approve ${paid} ${unit}`} <Arrow /></R2Button></div>
          <R2Button variant="text" onClick={onCancel}>{cancelLabel}</R2Button>
        </div>
      ) : (
        <div className="mt-6 grid gap-2 max-lg:sticky max-lg:bottom-[72px] max-lg:z-10 max-lg:-mx-4 sm:max-lg:-mx-6 max-lg:bg-[color:var(--r2-surface)] max-lg:px-4 sm:max-lg:px-6 max-lg:py-3">
          <R2Button onClick={onPay} busy={paying}>{paying ? "Paying" : `Pay ${paid} ${unit}`} {paying ? null : <Arrow />}</R2Button>
          <R2Button variant="text" onClick={onCancel} disabled={paying}>{cancelLabel}</R2Button>
        </div>
      )}
    </section>
  );
}
