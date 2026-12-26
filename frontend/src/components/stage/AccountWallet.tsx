"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { AccountIcon } from "@/components/r2/AccountIcons";
import { Arrow, R2Button, R2Copy, R2Field, R2Figure, R2Line, R2Notice, R2Row } from "@/components/r2/ui";
import { AddFunds } from "@/components/stage/AddFunds";
import { MoneyMethods } from "@/components/stage/MoneyMethods";
import { useMoney } from "@/hooks/useMoney";
import { withdrawMethods, type MoneyMethod } from "@/lib/agon/add-funds";
import { outsideWalletCopy } from "@/lib/agon/account-layout";
import type { AccountView } from "@/lib/agon/account-r2";
import { amount as dollars, unitFor } from "@/lib/agon/explore-r2";
import { freezeWallet, lowerLimits, requestUnfreeze, requestWithdraw, StageApiError } from "@/lib/agon/stage";
import { walletRefusalText } from "@/lib/agon/stage-copy";
import type { StageWallet } from "@/lib/agon/stage-types";

const path = (url: string) => { try { const u = new URL(url); return `${u.pathname}${u.search}`; } catch { return url; } };
const plain = (e: unknown) => (e instanceof StageApiError ? walletRefusalText(e.code) : "Something went wrong. Try again.");

export type Mainnet = StageWallet | null | "loading" | "error";
type Props = {
  view: Extract<AccountView, "wallet" | "limits" | "freeze" | "funds" | "withdraw">;
  wallet: StageWallet; mainnet: Mainnet; signInWallet: string | null; onChanged: () => void; go: (view: AccountView) => void;
};

/// Account money screens: balance, spending controls, freeze, add funds and withdraw.
export function AccountWallet(props: Props) {
  switch (props.view) {
    case "wallet": return <Balance {...props} />;
    case "limits": return <Limits {...props} />;
    case "freeze": return <Freeze {...props} />;
    case "funds": return <Funds {...props} />;
    case "withdraw": return <Withdraw {...props} />;
  }
}

/// Runs one wallet change at a time and keeps its plain-words failure.
function useChange() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    try { setError(await action()); } catch (e) { setError(plain(e)); } finally { setBusy(false); }
  }
  return { busy, run, alert: error ? <p role="alert" className="mt-4 text-[15px] leading-[22px] text-[color:var(--r2-error)]">{error}</p> : null };
}

export function SignInWallet({ address }: { address: string }) {
  return (
    <details className="mt-8 rounded-[20px] bg-[color:var(--r2-soft)] px-5 py-2">
      <summary className="flex min-h-11 cursor-pointer items-center rounded-[12px] text-[15px] font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">Sign-in wallet</summary>
      <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Listing fees are paid from it.</p>
      <p className="mt-2 break-all font-mono text-[13px] leading-[20px] text-ink">{address}</p>
      <div className="-ml-2 mt-1"><R2Copy text={address} label="Copy address" /></div>
    </details>
  );
}

function Balance({ wallet, mainnet, signInWallet }: Props) {
  const { show: n, exact } = useMoney();
  const held = wallet.balance === null ? null : n(wallet.balance);
  const holds = held === null ? null : exact("You hold exactly", wallet.balance);
  const outside = mainnet === "loading" ? "Loading" : mainnet === "error" ? "Could not be loaded" : !mainnet ? "Created when you first choose one" : mainnet.balance === null ? "Balance not available right now" : `${n(mainnet.balance)} real money`;
  return (
    <>
      {held !== null ? (
        <R2Figure value={held} unit={unitFor(wallet.networkId)} size={54} className="tracking-[-0.045em]" unitClass="text-[17px] tracking-normal text-[color:var(--r2-muted)]" />
      ) : <R2Notice tone="waiting" title="Balance not available right now">Check again in a minute. Your money is safe.</R2Notice>}
      {holds ? <p className="mt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{holds}</p> : null}
      {wallet.frozen ? <div className="mt-6"><R2Notice tone="attention" title="Spending is frozen">Open spending controls to resume.</R2Notice></div> : null}
      <dl className="mt-6 border-t border-[color:var(--r2-edge)] pt-4">
        <R2Line label="Daily limit" value={n(wallet.daily)} />
        <R2Line label="Left today" value={n(wallet.leftToday)} />
      </dl>
      <div className="mt-6">
        <R2Row href="#limits" tone="attention" icon={<AccountIcon name="sliders" />} title="Spending controls" detail="Lower a limit or freeze spending" />
        <R2Row href="/shop/balance" tone="ok" icon={<AccountIcon name="grid" />} title="Shop balance" detail="See prices in your currency" />
        <R2Row href="#outside" icon={<AccountIcon name="globe" />} title="Outside services" detail={outside} />
        <R2Row href="#withdraw" icon={<AccountIcon name="send" />} title="Withdraw" detail="To your bank or a crypto wallet" />
      </div>
      <div className="mt-10 grid gap-2">
        <R2Button href="#funds">Add funds <Arrow /></R2Button>
        <R2Button variant="text" href="#help">Get help</R2Button>
      </div>
      {signInWallet ? <SignInWallet address={signInWallet} /> : null}
    </>
  );
}

function Limits({ wallet, onChanged }: Props) {
  const { show: n, about } = useMoney();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [perHire, setPerHire] = useState("");
  const [daily, setDaily] = useState("");
  const [saved, setSaved] = useState(false);
  const limits = useChange();
  const thaw = useChange();

  const save = () => limits.run(async () => {
    setSaved(false);
    const out = await lowerLimits({ ...(perHire.trim() ? { perHire: perHire.trim() } : {}), ...(daily.trim() ? { daily: daily.trim() } : {}) });
    if (!out.ok) return walletRefusalText(out.code);
    setOpen(false); setPerHire(""); setDaily(""); setSaved(true); onChanged();
    return null;
  });

  return (
    <>
      {wallet.frozen ? (
        <R2Notice tone="attention" title="Spending is frozen">Nothing can be paid from this wallet. Resuming asks for your approval.</R2Notice>
      ) : (
        <R2Notice tone="waiting" title={`Daily limit  ·  ${n(wallet.daily)}`}>You can lower the limit or freeze spending. Freezing doesn't cancel earlier payments.</R2Notice>
      )}
      <dl className="mt-4">
        <R2Line label="Per hire" value={n(wallet.perHire)} />
        <R2Line label="Per day" value={n(wallet.daily)} />
        <R2Line label="Spent today" value={n(wallet.spentToday)} />
      </dl>
      <p className="mt-1 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">In {unitFor(wallet.networkId)}. The day resets at midnight UTC.</p>
      {saved ? <p role="status" className="mt-4 text-[15px] font-medium text-[color:var(--r2-ok)]">Limits saved.</p> : null}
      {open ? (
        <form className="mt-6 grid gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="grid grid-cols-2 gap-3">
            <R2Field label="Per hire, US dollars" value={perHire} onChange={(e) => setPerHire(e.target.value)} inputMode="decimal" autoComplete="off" placeholder={dollars(wallet.perHire) ?? wallet.perHire} hint={about(perHire) ?? undefined} />
            <R2Field label="Per day, US dollars" value={daily} onChange={(e) => setDaily(e.target.value)} inputMode="decimal" autoComplete="off" placeholder={dollars(wallet.daily) ?? wallet.daily} hint={about(daily) ?? undefined} />
          </div>
          <R2Button type="submit" busy={limits.busy} disabled={!perHire.trim() && !daily.trim()}>Save lower limits</R2Button>
          <R2Button variant="text" onClick={() => setOpen(false)}>Cancel</R2Button>
        </form>
      ) : (
        <div className="mt-4">
          <R2Row onClick={() => { setSaved(false); setOpen(true); }} icon={<AccountIcon name="sliders" />} title="Lower a limit" detail="Per hire or per day" />
          {!wallet.frozen ? <R2Row href="#freeze" tone="attention" icon={<AccountIcon name="warning" />} title="Freeze spending" detail="Review before freezing" /> : null}
        </div>
      )}
      {limits.alert}
      {thaw.alert}
      {!open ? (
        <div className="mt-10 grid gap-2">
          {wallet.frozen ? <R2Button busy={thaw.busy} onClick={() => void thaw.run(async () => { router.push(path((await requestUnfreeze()).approvalUrl)); return null; })}>Resume spending <Arrow /></R2Button> : null}
          <R2Button variant={wallet.frozen ? "text" : "primary"} href="#wallet">{wallet.frozen ? "Back to balance" : <>Back to balance <Arrow /></>}</R2Button>
        </div>
      ) : null}
    </>
  );
}

function Freeze({ wallet, onChanged, go }: Props) {
  const freeze = useChange();
  if (wallet.frozen) return (
    <>
      <R2Notice tone="attention" title="Spending is already frozen">Open spending controls to resume.</R2Notice>
      <div className="mt-10"><R2Button href="#limits">Spending controls <Arrow /></R2Button></div>
    </>
  );
  return (
    <>
      <R2Notice tone="attention" title="Work already paid for continues">You can still review orders and open receipts. Return to spending controls to resume.</R2Notice>
      {freeze.alert}
      <div className="mt-10 grid gap-3">
        <R2Button href="#limits">Keep spending enabled <Arrow /></R2Button>
        <R2Button variant="danger" busy={freeze.busy} onClick={() => void freeze.run(async () => { await freezeWallet(); onChanged(); go("limits"); return null; })}>Freeze spending</R2Button>
      </div>
    </>
  );
}

function Funds({ wallet, onChanged }: Props) {
  return (
    <>
      {wallet.testnet
        ? <R2Notice tone="ok" title="This is test money">It has no cash value. Real money cannot be used here.</R2Notice>
        : <R2Notice tone="attention" title="This is real money">Agon cannot refund outside services.</R2Notice>}
      <div className="mt-6"><AddFunds wallet={wallet} onDone={onChanged} /></div>
      {wallet.testnet ? <div className="mt-4"><R2Row href="/shop/balance" tone="ok" icon={<AccountIcon name="receipt" />} title="Shop test money" detail="Check availability" /></div> : null}
      <div className="mt-8"><R2Button variant="text" href="#wallet">Back to balance</R2Button></div>
    </>
  );
}

/// The real-money wallet that pays outside services. It can exist without a test wallet.
export function OutsideWallet({ mainnet: loaded, onMainnetChanged }: { mainnet: Mainnet; onMainnetChanged: () => void }) {
  const { show } = useMoney();
  if (loaded === "loading") return <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading this wallet.</p>;
  if (loaded === "error") return <R2Notice tone="attention" title="This wallet could not be loaded" role="alert">Nothing has changed. Try again in a moment.</R2Notice>;
  const mainnet = loaded;
  const outside = outsideWalletCopy(mainnet, show);
  return (
    <>
      <R2Notice tone="attention" title={mainnet ? "This is real money" : "No wallet for these yet"}>{outside.line}</R2Notice>
      {mainnet
        ? <div className="mt-6"><h2 className="mb-3 text-[22px] font-semibold leading-[30px] text-ink">{outside.title}</h2><AddFunds wallet={mainnet} onDone={onMainnetChanged} suggested="0.50" /></div>
        : <div className="mt-10"><R2Button href="/">Find an agent <Arrow /></R2Button></div>}
      <div className="mt-4"><R2Button variant="text" href="#wallet">Back to balance</R2Button></div>
    </>
  );
}

/// Takes money out: a bank account first, a crypto wallet as the optional way.
function Withdraw({ wallet, signInWallet }: Props) {
  const [picked, setPicked] = useState<MoneyMethod["id"] | null>(null);
  // Only an email account has a sign-in wallet here, and only that one can practise a bank withdrawal.
  const methods = withdrawMethods(signInWallet ? "circle" : "wallet", wallet.testnet);
  const method = methods.find((m) => m.id === picked);
  if (method) return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <h2 className="text-[20px] font-semibold leading-[26px] text-ink">{method.title}</h2>
      <WithdrawForm key={method.id} wallet={wallet} practiceTo={method.id === "bank" ? signInWallet : null} />
      <R2Button variant="text" onClick={() => setPicked(null)}>Choose another way</R2Button>
    </div>
  );
  return (
    <>
      <MoneyMethods label="Ways to withdraw" methods={methods} onPick={setPicked} />
      <div className="mt-8"><R2Button variant="text" href="#wallet">Back to balance</R2Button></div>
    </>
  );
}

/// The amount and where it goes. A practice bank withdrawal asks for no bank details: the test money
/// goes back to the starter money it came from.
function WithdrawForm({ wallet, practiceTo }: { wallet: StageWallet; practiceTo: string | null }) {
  const { show: n, about } = useMoney();
  const router = useRouter();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const change = useChange();
  const send = () => change.run(async () => {
    const out = await requestWithdraw(practiceTo ?? to.trim(), amount.trim());
    if (!out.ok || !out.approvalUrl) return walletRefusalText(out.code, out.max && n(out.max));
    router.push(path(out.approvalUrl));
    return null;
  });
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {practiceTo ? <R2Notice tone="attention" title="This is practice">No bank is contacted. The test money goes back to your starter money.</R2Notice> : (
        <R2Field label="Wallet address" value={to} onChange={(e) => setTo(e.target.value)} required pattern="\s*0x[0-9a-fA-F]{40}\s*" title="A full 0x wallet address" placeholder="0x…" autoComplete="off" spellCheck={false} mono />
      )}
      <R2Field label="Amount in US dollars" value={amount} onChange={(e) => setAmount(e.target.value)} required inputMode="decimal" autoComplete="off" placeholder="0.00"
        hint={[about(amount), wallet.balance === null ? null : `Available ${n(wallet.balance)} ${unitFor(wallet.networkId)}`].filter(Boolean).join("  ·  ") || undefined} />
      {practiceTo ? null : <R2Notice tone="attention" title="Check the address first">It must accept USDC on {wallet.network}. Money sent to the wrong place cannot be returned.</R2Notice>}
      {change.alert}
      <R2Button type="submit" busy={change.busy}>Continue <Arrow /></R2Button>
    </form>
  );
}
