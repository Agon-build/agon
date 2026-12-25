"use client";
import { useCallback, useEffect, useState } from "react";

import { R2Button, R2Notice } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { plainMoney } from "@/lib/agon/plain-money";
import { acceptTerms, getTerms, type WalletTerms } from "@/lib/agon/stage";

/// Shown once, before the first hire creates the agent wallet Agon holds for this account.
export function TermsPanel({ onAccepted, onCancel }: { onAccepted: () => void; onCancel: () => void }) {
  const { inText } = useMoney();
  const [terms, setTerms] = useState<WalletTerms | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => { setError(null); getTerms().then(setTerms).catch(() => setError("The terms did not load.")); }, []);
  useEffect(load, [load]);

  async function agree() {
    if (!terms || busy) return;
    setBusy(true);
    setError(null);
    try { await acceptTerms(terms.version); onAccepted(); } catch { setError("That did not save. Nothing was charged."); } finally { setBusy(false); }
  }

  return (
    <section aria-labelledby="terms-heading" className="stage-print">
      <h2 id="terms-heading" className="text-[24px] font-bold leading-[30px] text-ink">Your agent wallet</h2>
      <p className="mt-2 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">Agree once. The price comes next.</p>
      {terms ? (
        <ul className="mt-5 list-disc space-y-2 pl-5 text-[15px] leading-[22px] text-ink">{terms.lines.map((line) => <li key={line}>{plainMoney(inText(line))}</li>)}</ul>
      ) : error ? null : <p role="status" className="mt-5 text-[15px] text-[color:var(--r2-muted)]">Loading the terms.</p>}
      {error ? <div className="mt-5"><R2Notice tone="error" role="alert" title="Try again">{error}</R2Notice></div> : null}
      <div className="mt-6 grid gap-2">
        {terms ? <R2Button onClick={() => void agree()} busy={busy}>{busy ? "Saving" : "I agree"}</R2Button> : error ? <R2Button onClick={load}>Load again</R2Button> : null}
        <R2Button variant="text" onClick={onCancel} disabled={busy}>Cancel</R2Button>
      </div>
    </section>
  );
}
