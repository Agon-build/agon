"use client";
import { AddFunds } from "@/components/stage/AddFunds";
import { R2Button, R2Notice } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { unitFor } from "@/lib/agon/explore-r2";
import { shortfall } from "@/lib/agon/hire-layout";
import { topUpAmount } from "@/lib/agon/hire-panel";
import type { StageWallet } from "@/lib/agon/stage-types";

/// R2 key "low" (frame 41:4644). Shown in place of the quote when the agent wallet cannot cover
/// the price, with the exact shortfall. The page asks again on its own once the balance covers it.
export function TopUpPanel({ wallet, price, onFunded, onCancel }: { wallet: StageWallet | null; price: string; onFunded: () => void; onCancel: () => void }) {
  const short = shortfall(price, wallet?.balance ?? null);
  const unit = unitFor(wallet?.networkId);
  const { show: n } = useMoney();
  return (
    <section aria-labelledby="topup-heading" className="stage-print">
      <h2 id="topup-heading" className="text-[24px] font-bold leading-[30px] text-ink">Balance too low</h2>
      <p className="mt-2 text-[15px] text-[color:var(--r2-muted)]">No payment was made.</p>
      <div className="mt-5">
        <R2Notice tone="attention" title={short ? `You need ${n(short)} more` : `${n(price)} ${unit} to hire`} role="status">
          {wallet?.balance ? `Available ${n(wallet.balance)} ${unit}. ` : ""}The answer costs {n(price)} including the fee.
        </R2Notice>
      </div>
      {wallet ? (
        <div className="mt-5">
          <AddFunds key={price} wallet={wallet} onDone={onFunded} suggested={topUpAmount(price, wallet.balance)} />
        </div>
      ) : null}
      <p className="mt-4 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Your request is kept. The price comes back when the funds land.</p>
      <div className="mt-6 grid gap-2">
        <R2Button variant="text" href="/account#funds">See funding options</R2Button>
        <R2Button variant="text" onClick={onCancel}>Back</R2Button>
      </div>
    </section>
  );
}
