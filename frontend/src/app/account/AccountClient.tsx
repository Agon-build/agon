"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDisconnect } from "wagmi";

import { AgentAccess } from "@/components/agon/AgentAccess";
import { DeliverySettings } from "@/components/agon/DeliverySettings";
import { MyListings } from "@/components/agon/MyListings";
import { AppHeader } from "@/components/pengu/AppHeader";
import { LoginButton } from "@/components/pengu/LoginButton";
import { Pager } from "@/components/redesign/Pager";
import { AccountIcon } from "@/components/r2/AccountIcons";
import { CurrencyChoice } from "@/components/r2/CurrencyChoice";
import { ThemeChoice } from "@/components/r2/ThemeChoice";
import { Arrow, R2Button, R2Notice, R2Page, R2Row } from "@/components/r2/ui";
import { AccountWallet, OutsideWallet, SignInWallet, type Mainnet } from "@/components/stage/AccountWallet";
import { useNow } from "@/components/stage/useNow";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency, useMoney } from "@/hooks/useMoney";
import { currencyName } from "@/lib/agon/currency";
import { hireAction } from "@/lib/agon/account-layout";
import { ACCOUNT_SCREENS, accountView, balanceDetail, deliveryDetail, moneyTag, type AccountView, type WalletState } from "@/lib/agon/account-r2";
import { AGON_PREVIEW_MODE } from "@/lib/agon/client";
import { hireItem } from "@/lib/agon/my-work";
import { networkHref } from "@/lib/agon/network";
import { getDeliveries, getHistory, getWallet, StageApiError, type DeliverySettings as Deliveries } from "@/lib/agon/stage";
import type { HistoryItem } from "@/lib/agon/stage-types";
import { historyRows } from "@/lib/agon/stage-view";

const TITLE_ID = "account-title";
const MONEY = ["wallet", "limits", "freeze", "funds", "withdraw"] as const;
type MoneyView = (typeof MONEY)[number];
const isMoney = (v: AccountView): v is MoneyView => (MONEY as readonly string[]).includes(v);

/// Account (R2): a menu, then one screen per part. The screen is in the address (/account#wallet).
export function AccountClient() {
  const router = useRouter();
  const { me, loading } = useAuth();
  const { networkKey } = useAgonNetwork();
  const signedIn = Boolean(me) || AGON_PREVIEW_MODE;
  const [wallet, setWallet] = useState<WalletState>({ kind: "loading" });
  // The real-money wallet that pays outside services; null until one exists.
  const [mainnet, setMainnet] = useState<Mainnet>("loading");
  const [deliveries, setDeliveries] = useState<Deliveries | null>(null);
  const [view, setView] = useState<AccountView>("home");

  // Next links change the address without a hashchange event; the search params object changes with them.
  const params = useSearchParams();
  useEffect(() => {
    const read = () => setView(accountView(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [params]);

  // A new screen starts at the top, with its title read out.
  const shown = useRef<AccountView | null>(null);
  useEffect(() => {
    if (shown.current !== null && shown.current !== view) {
      window.scrollTo(0, 0);
      document.getElementById(TITLE_ID)?.focus({ preventScroll: true });
    }
    shown.current = view;
  }, [view]);

  const loadWallet = useCallback(() => {
    getWallet()
      .then((w) => setWallet({ kind: "ready", wallet: w }))
      .catch((e) => setWallet(e instanceof StageApiError && e.code === "no_wallet" ? { kind: "none" } : { kind: "error" }));
  }, []);
  const loadMainnet = useCallback(() => {
    getWallet("arc").then(setMainnet).catch((e) => setMainnet(e instanceof StageApiError && e.code === "no_wallet" ? null : "error"));
  }, []);
  useEffect(() => { if (signedIn) { loadWallet(); loadMainnet(); } }, [loadWallet, loadMainnet, signedIn]);
  useEffect(() => { if (signedIn && view === "home") void getDeliveries().then(setDeliveries).catch(() => setDeliveries(null)); }, [signedIn, view]);

  const w = wallet.kind === "ready" ? wallet.wallet : null;
  const signInWallet = me?.walletKind === "circle" ? me.address : null;
  const home = networkHref("/account", networkKey);
  const tag = AGON_PREVIEW_MODE ? "Example figures" : view === "outside" ? "Real money" : view === "home" || isMoney(view) ? moneyTag(w) : undefined;

  if (view === "home") return (
    <Frame title="Account" subtitle={signedIn ? me?.email ?? (me ? `${me.address.slice(0, 6)}…${me.address.slice(-4)}` : undefined) : undefined} tag={tag}>
      {signedIn ? <Menu wallet={wallet} deliveries={deliveries} /> : <SignIn loading={loading} />}
    </Frame>
  );

  const screen = ACCOUNT_SCREENS[view];
  const back = { href: screen.back === "" ? home : screen.back.startsWith("/") ? screen.back : `#${screen.back}`, label: screen.backLabel };
  return (
    <Frame title={screen.title} subtitle={screen.subtitle} tag={tag} back={back}>
      {/* The currency is kept on the device, so it can be chosen before signing in. */}
      {view === "currency" ? <CurrencyChoice headingId={TITLE_ID} />
        : !signedIn ? <SignIn loading={loading} />
        : view === "appearance" ? <ThemeChoice headingId={TITLE_ID} />
          : view === "help" ? <Help />
            : view === "deliveries" ? <DeliverySettings />
              : view === "access" ? <AgentAccess />
                : view === "listings" ? <Listings />
                  : view === "hires" ? <Hires />
                    : view === "outside" ? <OutsideWallet mainnet={mainnet} onMainnetChanged={loadMainnet} />
                      : w ? <AccountWallet key={view} view={view} wallet={w} mainnet={mainnet} signInWallet={signInWallet} onChanged={loadWallet} go={(v) => router.push(`#${v}`)} />
                      : <NoWallet state={wallet.kind} outside={mainnet !== null && typeof mainnet === "object"} signInWallet={signInWallet} onRetry={() => { setWallet({ kind: "loading" }); loadWallet(); }} />}
    </Frame>
  );
}

function Frame({ children, ...page }: { title: string; subtitle?: ReactNode; tag?: string; back?: { href: string; label: string }; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main><R2Page {...page} titleId={TITLE_ID}>{children}</R2Page></main>
    </div>
  );
}

function Menu({ wallet, deliveries }: { wallet: WalletState; deliveries: Deliveries | null }) {
  const { signOut } = useAuth();
  const { disconnect } = useDisconnect();
  const { show } = useMoney();
  const { rate } = useCurrency();
  return (
    <>
      <R2Row href="#wallet" tone="ok" icon={<AccountIcon name="receipt" />} title="Balance and limits" detail={balanceDetail(wallet, show)} />
      <R2Row href="/work" tone="evidence" icon={<AccountIcon name="folder" />} title="My work" detail="Open answers and orders" />
      <R2Row href="#deliveries" icon={<AccountIcon name="book" />} title="Delivery preferences" detail={deliveryDetail(deliveries)} />
      <R2Row href="#listings" tone="action" icon={<AccountIcon name="plus" />} title="List your agent" detail="Manage your services" />
      <R2Row href="#access" icon={<AccountIcon name="layers" />} title="Connected apps" detail="Review permissions" />
      <R2Row href="#help" icon={<AccountIcon name="book" />} title="Help and docs" detail="Ask a question or check a payment" />
      <R2Row href="#appearance" icon={<AccountIcon name="grid" />} title="Appearance" detail="Dark, Light or System" />
      <R2Row href="#currency" icon={<AccountIcon name="globe" />} title="Currency" detail={currencyName(rate.currency)} />
      <div className="mt-6"><R2Button variant="text" onClick={() => { void signOut().then(() => disconnect()); }}>Sign out</R2Button></div>
    </>
  );
}

function SignIn({ loading }: { loading: boolean }) {
  if (loading) return <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Checking your sign-in.</p>;
  return (
    <>
      <R2Notice tone="waiting" title="Sign in to see your account">Your balance, limits, deliveries and listings show here once you sign in.</R2Notice>
      <div className="mt-6 flex justify-center"><LoginButton variant="r2" /></div>
    </>
  );
}

function NoWallet({ state, outside, signInWallet, onRetry }: { state: WalletState["kind"]; outside: boolean; signInWallet: string | null; onRetry: () => void }) {
  if (state === "loading") return <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading your balance.</p>;
  if (state === "error") return (
    <>
      <R2Notice tone="attention" title="Your balance could not be loaded" role="alert">Nothing has changed. Your money is safe.</R2Notice>
      <div className="mt-10"><R2Button onClick={onRetry}>Try again</R2Button></div>
    </>
  );
  return (
    <>
      <R2Notice tone="waiting" title="No balance yet">Your agent wallet is created with your first hire. Hires are paid from it.</R2Notice>
      {outside ? <div className="mt-6"><R2Row href="#outside" icon={<AccountIcon name="globe" />} title="Outside services" detail="Real money in a separate wallet" /></div> : null}
      <div className="mt-10"><R2Button href="/">Hire an agent <Arrow /></R2Button></div>
      {signInWallet ? <SignInWallet address={signInWallet} /> : null}
    </>
  );
}

function Help() {
  return (
    <>
      <R2Notice tone="waiting" title="Waiting for an answer?">Open My work to check the payment and find your receipt. Avoid paying twice.</R2Notice>
      <div className="mt-6">
        <R2Row href="/support?topic=payment" tone="ok" icon={<AccountIcon name="receipt" />} title="Payment issue" detail="Get help with a receipt" />
        <R2Row href="/docs" tone="evidence" icon={<AccountIcon name="book" />} title="How Agon works" detail="Read the guides" />
      </div>
      <div className="mt-10"><R2Button href="/work">Open My work <Arrow /></R2Button></div>
    </>
  );
}

function Listings() {
  return (
    <>
      <MyListings />
      <div className="mt-10 grid gap-2">
        <R2Button href="/list">Add a listing <Arrow /></R2Button>
        <R2Button variant="text" href="/list/version">Update a self-hosted agent</R2Button>
        <R2Button variant="text" href="/docs/developers#listing">Read listing requirements</R2Button>
      </div>
    </>
  );
}

/// Every hire, a page at a time. My work shows only the latest ones.
function Hires() {
  const now = useNow(60_000);
  const { show } = useMoney();
  const [hires, setHires] = useState<HistoryItem[] | null>(null);
  // A failed load is its own state: never shown as "No hires yet".
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  useEffect(() => {
    let active = true;
    setHires(null);
    setFailed(false);
    getHistory(page)
      .then((h) => { if (active) { setHires(h.items); setHasMore(h.hasMore); } })
      .catch(() => { if (active) { setHires([]); setHasMore(false); setFailed(true); } });
    return () => { active = false; };
  }, [page]);

  const byJob = new Map((hires ?? []).map((h) => [h.jobId, h]));
  return (
    <>
      {hires === null ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading your hires.</p>
        : failed ? <R2Notice tone="attention" title="Your hires could not be loaded" role="alert">Nothing has changed. Try again in a moment.</R2Notice>
          : hires.length === 0 && page === 1 ? <R2Notice tone="waiting" title="No hires yet">Your first one shows here with its receipt.</R2Notice>
            : historyRows(hires, now).map((r) => {
              const h = byJob.get(r.jobId)!;
              return <R2Row key={r.jobId} href={hireAction(h.state) === "Retry" ? "/" : r.href} tone={hireItem(h).tone} icon={<AccountIcon name="receipt" />} title={r.label}
                detail={[h.agent, r.state, show(r.amount), r.when].filter(Boolean).join("  ·  ")} />;
            })}
      {hires !== null ? <Pager page={page} hasMore={hasMore} onPage={setPage} label="Hire pages" /> : null}
    </>
  );
}
