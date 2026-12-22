"use client";
import { useState } from "react";

import { Arrow, R2Button, R2Copy, R2Field } from "@/components/r2/ui";
import { sendErrorText, useUsdcSend } from "@/components/stage/useUsdcSend";
import { parseAmount } from "@/lib/agon/add-funds";
import type { StageWallet } from "@/lib/agon/stage-types";

const LINK = "text-[color:var(--r2-action)] underline underline-offset-4";

/// Moves USDC from the signed-in account's own wallet into its agent wallet:
/// a browser wallet signs the transfer, a Circle wallet confirms it here.
export function AddFunds({ wallet, onDone, suggested }: { wallet: StageWallet; onDone: () => void; suggested?: string }) {
  const { path, send: sendUsdc } = useUsdcSend(wallet.testnet);
  const [amount, setAmount] = useState(suggested ?? "1.00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ tx: string | null; note: string } | null>(null);
  const atomic = parseAmount(amount);
  const direct = path !== "address-only";
  const unit = wallet.testnet ? "test USDC" : "real USDC";

  function refreshSoon() {
    onDone();
    window.setTimeout(onDone, 5_000);
  }

  async function send() {
    if (!atomic) return;
    setBusy(true);
    setError(null);
    setSent(null);
    try {
      const { tx } = await sendUsdc(wallet.address, atomic);
      setSent({ tx, note: tx ? `Sent ${amount.trim()} ${unit}.` : `Transfer of ${amount.trim()} ${unit} submitted. It lands in a few seconds.` });
      refreshSoon();
    } catch (e) {
      setError(sendErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      {direct ? (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <R2Field label={`Amount in ${unit}`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoComplete="off" aria-invalid={!atomic}
            hint={`From your ${path === "wallet" ? "connected" : "sign-in"} wallet, on ${wallet.network}.`} />
          <R2Button type="submit" disabled={!atomic} busy={busy}>{busy ? "Waiting for approval" : <>Add {atomic ? amount.trim() : ""} {unit} <Arrow /></>}</R2Button>
        </form>
      ) : null}
      {sent ? (
        <p role="status" className="text-[15px] leading-[22px] text-ink">
          {sent.note}{" "}
          {sent.tx ? <a href={`${wallet.explorer}/tx/${sent.tx}`} target="_blank" rel="noopener noreferrer" className={LINK}>View on Arc</a> : null}
        </p>
      ) : null}
      {error ? <p role="alert" className="text-[15px] leading-[22px] text-[color:var(--r2-error)]">{error}</p> : null}
      <div className="rounded-[20px] bg-[color:var(--r2-soft)] p-5">
        <p className="text-[15px] leading-[22px] text-ink">{direct ? "Or send" : "Send"} {unit} on {wallet.network} to this address:</p>
        <p className="mt-2 break-all font-mono text-[13px] leading-[20px] text-ink">{wallet.address}</p>
        <div className="-ml-2 mt-1"><R2Copy text={wallet.address} label="Copy address" /></div>
        {wallet.testnet ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Get test USDC from <a href="https://faucet.circle.com" target="_blank" rel="noopener noreferrer" className={LINK}>Circle's faucet</a>. Choose Arc Testnet and paste this address.</p> : null}
      </div>
    </div>
  );
}
