"use client";
import { useState } from "react";

import { AccountIcon } from "@/components/r2/AccountIcons";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Arrow, R2Button, R2Copy, R2Field, R2Line, R2Notice, R2Row } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { sendErrorText, useUsdcSend } from "@/components/stage/useUsdcSend";
import { depositMethods, parseAmount, type DepositMethod } from "@/lib/agon/add-funds";
import { moneyName } from "@/lib/agon/plain-money";
import type { StageWallet } from "@/lib/agon/stage-types";

const LINK = "text-[color:var(--r2-action)] underline underline-offset-4";
const ICON: Record<DepositMethod["id"], React.ReactNode> = { card: <AccountIcon name="receipt" />, bank: <ExploreIcon name="briefcase" />, crypto: <AccountIcon name="layers" /> };
type Props = { wallet: StageWallet; onDone: () => void; suggested?: string };

/// Adds money to the agent wallet: card or bank first, a crypto wallet as the other way.
export function AddFunds(props: Props) {
  const { path } = useUsdcSend(props.wallet.testnet);
  const methods = depositMethods(path, props.wallet.testnet);
  const [picked, setPicked] = useState<DepositMethod["id"] | null>(null);
  const method = methods.find((m) => m.id === picked);

  if (method) return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <h3 className="text-[20px] font-semibold leading-[26px] text-ink">{method.title}</h3>
      {method.id === "crypto" ? <CryptoDeposit {...props} /> : <PracticeDeposit {...props} method={method} />}
      <R2Button variant="text" onClick={() => setPicked(null)}>Choose another way</R2Button>
    </div>
  );
  return (
    <ul aria-label="Ways to add funds">
      {methods.map((m) => (
        <li key={m.id}><R2Row onClick={m.ready ? () => setPicked(m.id) : undefined} icon={ICON[m.id]} tone={!m.ready ? "waiting" : m.id === "crypto" ? "evidence" : "action"} title={m.title} detail={m.detail} /></li>
      ))}
    </ul>
  );
}

/// Sends from the account's own wallet to its agent wallet, one at a time.
function useDeposit({ wallet, onDone, suggested }: Props) {
  const { path, send } = useUsdcSend(wallet.testnet);
  const [amount, setAmount] = useState(suggested ?? "1.00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ tx: string | null; amount: string } | null>(null);
  const atomic = parseAmount(amount);

  async function submit(failed: (e: unknown) => string): Promise<boolean> {
    if (!atomic || busy) return false;
    setBusy(true); setError(null); setSent(null);
    try {
      const { tx } = await send(wallet.address, atomic);
      setSent({ tx, amount: amount.trim() });
      onDone();
      window.setTimeout(onDone, 5_000);
      return true;
    } catch (e) {
      setError(failed(e));
      return false;
    } finally { setBusy(false); }
  }
  const alert = error ? <p role="alert" className="text-[15px] leading-[22px] text-[color:var(--r2-error)]">{error}</p> : null;
  return { path, amount, setAmount, atomic, busy, sent, alert, submit };
}

/// The card or bank steps, on test money. No card or bank details are asked for; the test money
/// comes from the account's own starter money, so the balance really changes.
function PracticeDeposit({ method, ...props }: Props & { method: DepositMethod }) {
  const { show, about } = useMoney();
  const d = useDeposit(props);
  const [review, setReview] = useState(false);
  if (d.sent) return (
    <div role="status"><R2Notice tone="ok" title="Deposit sent">{show(d.sent.amount)} test money is on its way. Your balance updates in a few seconds.</R2Notice></div>
  );
  const notice = (
    <R2Notice tone="attention" title="This is practice">
      {method.id === "card" ? "No card is charged. The test money comes from your starter money." : "No bank is contacted. The test money comes from your starter money."}
    </R2Notice>
  );
  if (review) return (
    <>
      {notice}
      <dl>
        <R2Line label="Pay with" value={`${method.title} (practice)`} />
        <R2Line label="Amount" value={`${show(d.amount.trim())} test money`} />
        <R2Line label="Goes to" value="Your agent wallet" />
      </dl>
      {d.alert}
      <R2Button busy={d.busy} onClick={() => void d.submit(() => "The deposit did not go through. Your starter money may be used up.")}>{d.busy ? "Adding test money" : <>Confirm deposit <Arrow /></>}</R2Button>
      {!d.busy ? <R2Button variant="text" onClick={() => setReview(false)}>Change the amount</R2Button> : null}
    </>
  );
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (d.atomic) setReview(true); }}>
      {notice}
      <R2Field label="Amount in US dollars" value={d.amount} onChange={(e) => d.setAmount(e.target.value)} inputMode="decimal" autoComplete="off" aria-invalid={!d.atomic} hint={d.atomic ? about(d.amount) ?? undefined : "Enter an amount up to $1,000."} />
      <R2Button type="submit" disabled={!d.atomic}>Continue <Arrow /></R2Button>
    </form>
  );
}

/// The crypto way. Currency and network are named here because money sent on another one can be lost.
function CryptoDeposit(props: Props) {
  const { wallet } = props;
  const { show, about } = useMoney();
  const d = useDeposit(props);
  const connected = d.path === "wallet";
  const unit = moneyName(wallet.testnet);
  return (
    <>
      {connected ? (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void d.submit(sendErrorText); }}>
          <R2Field label="Amount in US dollars" value={d.amount} onChange={(e) => d.setAmount(e.target.value)} inputMode="decimal" autoComplete="off" aria-invalid={!d.atomic} hint={[d.atomic ? about(d.amount) : null, `USDC from your connected wallet, on ${wallet.network}.`].filter(Boolean).join(". ")} />
          <R2Button type="submit" disabled={!d.atomic} busy={d.busy}>{d.busy ? "Waiting for approval" : <>Add {d.atomic ? show(d.amount.trim()) : ""} {unit} <Arrow /></>}</R2Button>
        </form>
      ) : null}
      {d.sent ? (
        <p role="status" className="text-[15px] leading-[22px] text-ink">
          Sent {show(d.sent.amount)} {unit}.{" "}
          {d.sent.tx ? <a href={`${wallet.explorer}/tx/${d.sent.tx}`} target="_blank" rel="noopener noreferrer" className={LINK}>Technical details</a> : null}
        </p>
      ) : null}
      {d.alert}
      <div className="rounded-[20px] bg-[color:var(--r2-soft)] p-5">
        <p className="text-[15px] font-semibold leading-[22px] text-ink">{connected ? "Or send it yourself" : "Send to this address"}</p>
        <p className="mt-1 text-[15px] leading-[22px] text-ink">Send only {wallet.testnet ? "test " : ""}USDC on {wallet.network}. Anything else can be lost.</p>
        <p className="mt-3 break-all font-mono text-[13px] leading-[20px] text-ink">{wallet.address}</p>
        <div className="-ml-2 mt-1"><R2Copy text={wallet.address} label="Copy address" /></div>
        {wallet.testnet ? <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Get free test USDC from <a href="https://faucet.circle.com" target="_blank" rel="noopener noreferrer" className={LINK}>Circle's faucet</a>. Choose {wallet.network} and paste this address.</p> : null}
      </div>
    </>
  );
}
