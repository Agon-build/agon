"use client";
import { useEffect, useState } from "react";

import { Arrow, R2Button, R2Line, R2Notice } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { isOutside, moneyLabel, unitFor } from "@/lib/agon/explore-r2";
import { feeLine } from "@/lib/agon/hire-layout";
import { pickReason } from "@/lib/agon/plain-money";
import { hasFee, sourceLabel } from "@/lib/agon/route-view";
import type { RoutePick } from "@/lib/agon/stage-types";

/// R2 keys "external" (41:3082) and "clarify" (41:5941): the hire about to be priced, with the
/// price, the routing fee and the total. An outside service shows that it is paid up front.
/// A missing input is asked for here before the exact price is checked.
export function RouteCard({ pick, alternatives, question, missing, busy, note, direct = false, onSwap, onQuote, onCancel, heading = "Your hire", cancelLabel = "Cancel" }: {
  pick: RoutePick;
  alternatives: RoutePick[];
  question: string | null;
  missing: string[];
  busy: boolean;
  note?: string | null;
  direct?: boolean;
  onSwap: (p: RoutePick) => void;
  onQuote: (answers?: Record<string, string>) => void;
  onCancel: () => void;
  heading?: string;
  cancelLabel?: string;
}) {
  const [answer, setAnswer] = useState("");
  const field = missing[0] ?? null;
  // A new question starts with an empty box.
  useEffect(() => { setAnswer(""); }, [field]);
  const submit = () => onQuote(field && answer.trim() ? { [field]: answer.trim() } : undefined);
  const outside = isOutside(pick);
  const unit = unitFor(pick.network);
  const { show: n, lines } = useMoney();
  const split = lines([pick.price, pick.fee], pick.total);
  return (
    <section aria-labelledby="route-heading" className="stage-print rounded-[20px] border border-[color:var(--r2-stroke)] p-5">
      <p className="text-[13px] text-[color:var(--r2-muted)]">{field ? "One more detail" : outside ? "Outside service" : heading}</p>
      <h2 id="route-heading" className="mt-1 break-words text-[24px] font-bold leading-[30px] text-ink">{pick.name}</h2>
      <p className="mt-1 text-[15px] text-[color:var(--r2-muted)]">{sourceLabel(pick)}</p>
      {pick.reason ? <p className="mt-3 text-[15px] leading-[22px] text-ink">{pickReason(pick.reason)}</p> : pick.description ? <p className="mt-3 line-clamp-3 text-[15px] leading-[22px] text-ink">{pick.description}</p> : null}
      {note ? <p className="mt-3 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{note}</p> : null}

      {field ? (
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label htmlFor="route-answer" className="block text-[17px] font-semibold leading-[22px] text-ink">{question ?? `What should Agon use for ${field}?`}</label>
          <div className="mt-2 rounded-[16px] bg-[color:var(--r2-soft)] px-4 py-3 focus-within:ring-2 focus-within:ring-[color:var(--r2-action)]">
            <span className="block text-[13px] text-[color:var(--r2-muted)]">{field}</span>
            <input
              id="route-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} disabled={busy} autoComplete="off"
              className="min-h-9 w-full bg-transparent text-[17px] text-ink focus:outline-none"
            />
          </div>
        </form>
      ) : null}

      {outside ? (
        <div className="mt-5"><R2Notice tone="attention" title="You pay up front">If {pick.name} doesn&apos;t answer, Agon can&apos;t refund the service price. Agon charges its fee only if you get an answer.</R2Notice></div>
      ) : null}

      <dl className="mt-5">
        {/* With no fee the price is the total, so it shows once. */}
        {hasFee(pick.fee) ? <R2Line label={outside ? pick.name : "Price"} value={split.parts[0]} /> : null}
        <R2Line label="Agon fee" value={feeLine(direct, pick.fee, () => split.parts[1]!)} />
        <R2Line label="Total" value={`${split.total} ${unit}`} strong divider />
      </dl>

      <div className="mt-6 grid gap-2">
        <R2Button onClick={submit} disabled={busy || (Boolean(field) && !answer.trim())} busy={busy}>{busy ? "Checking the price" : field ? "Update request" : "Get the exact price"} {busy ? null : <Arrow />}</R2Button>
        <R2Button variant="text" onClick={onCancel} disabled={busy}>{cancelLabel}</R2Button>
      </div>
      <p className="mt-1 text-center text-[13px] text-[color:var(--r2-muted)]">Nothing is paid until you press Pay.</p>

      {alternatives.length > 0 ? (
        <div className="mt-6 border-t border-[color:var(--r2-edge)] pt-4">
          <h3 className="text-[18px] font-bold leading-[24px] text-ink">Other fits</h3>
          <ul className="mt-1">
            {alternatives.map((a) => (
              <li key={a.reference}>
                <button
                  type="button" onClick={() => onSwap(a)} disabled={busy}
                  className="r2-press flex min-h-[60px] w-full items-center justify-between gap-4 border-b border-[color:var(--r2-edge)] py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:opacity-60"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-[16px] font-semibold text-ink">{a.name}</span>
                    <span className="block text-[13px] text-[color:var(--r2-muted)]">{sourceLabel(a)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="r2-num block text-[15px] font-medium leading-[20px] text-ink">{n(a.total)}</span>
                    <span className="block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{moneyLabel(a.network)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
