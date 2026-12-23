"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAccount, useChainId, useDisconnect, useSignMessage, useSwitchChain } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";

import { Arrow, R2Button, R2Line, R2Notice, R2Page } from "@/components/r2/ui";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { isAgonRoute } from "@/lib/agon/routes";
import { signInErrorText } from "@/lib/agon/sign-in-copy";
import { arcTestnet } from "@/lib/arc";
import { EmailOtpUnavailableError, enrollPasskey, loginWithSigner, OtpRequiredError, sessionFromEmail, signInWithEmail, startEmailOtp, verifyEmailOtp } from "@/lib/auth";
import { IS_AGON_DEPLOYMENT, PRODUCT_NAME } from "@/lib/product";
import { logRawError, reportEvent } from "@/lib/report";

type View = "email" | "code" | "options";
const LINK = "inline-flex min-h-11 items-center rounded-[12px] px-3 text-[15px] text-[color:var(--r2-muted)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";
const BOX = "mt-3 block w-full rounded-[16px] border border-[color:var(--r2-stroke)] bg-transparent text-ink placeholder:text-[color:var(--r2-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:opacity-60";
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/// R2 keys login, signin, code, verify and options (frames 41:1979, 41:5848, 41:1999, 41:5868,
/// 41:3576). The sign-in page and the sign-in dialog both show this. A code from the email is the
/// first choice; a passkey is used only where the server does not send codes.
export function SignInFlow({ titleId, leave, focusOnOpen = false }: {
  titleId: string; leave: { label: string; href?: string; onClick?: () => void }; focusOnOpen?: boolean;
}) {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { openConnectModal } = useConnectModal();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { signMessageAsync } = useSignMessage();
  const { me, refresh, signOut } = useAuth();
  const pathname = usePathname() ?? "/";
  const { network, networkKey } = useAgonNetwork();
  const agon = IS_AGON_DEPLOYMENT || isAgonRoute(pathname);
  const emailOn = !agon || networkKey === "arc-testnet";
  const targetChain = agon ? network.chainId : arcTestnet.id;

  // A wallet that just connected still needs its signature, so that screen opens first.
  const [view, setView] = useState<View>(() => (isConnected || !emailOn ? "options" : "email"));
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"email" | "code" | "resend" | "wallet" | "passkey" | null>(null);
  const [resent, setResent] = useState(false);
  const [enrolled, setEnrolled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const moved = useRef(focusOnOpen);
  const signedIn = Boolean(me);
  // Each new screen takes focus: its field when it has one, else its title.
  useEffect(() => {
    if (!moved.current) { moved.current = true; return; }
    const target = signedIn ? null : root.current?.querySelector<HTMLElement>("input");
    (target ?? document.getElementById(titleId))?.focus({ preventScroll: true });
  }, [view, signedIn, titleId]);

  const show = (next: View) => { setView(next); setError(null); setResent(false); };

  async function run(kind: NonNullable<typeof busy>, work: () => Promise<void>) {
    setBusy(kind); setError(null); setResent(false);
    try { await work(); } catch (e) {
      setError(signInErrorText(e));
      logRawError(kind === "passkey" ? "passkey_enroll_error" : kind === "code" ? "otp_verify_error" : "login_error", e, { context: { method: kind === "wallet" ? "wallet" : "email" } });
    } finally { setBusy(null); }
  }

  function submitEmail(e: FormEvent) {
    e.preventDefault(); e.stopPropagation();
    const to = email.trim();
    if (!to) { setError("Enter your email address."); return; }
    void run("email", async () => {
      try {
        await startEmailOtp(to);
        setCode(""); setView("code");
        return;
      } catch (e) {
        if (!(e instanceof EmailOtpUnavailableError)) throw e;
      }
      try {
        const result = await signInWithEmail(to);
        await refresh();
        reportEvent("login", { context: { method: "email", isNew: result.isNew, seeded: result.seeded } });
      } catch (e) {
        if (!(e instanceof OtpRequiredError)) throw e;
        setCode(""); setView("code");
        await startEmailOtp(to);
      }
    });
  }

  function submitCode(e: FormEvent) {
    e.preventDefault(); e.stopPropagation();
    if (!/^[0-9]{6}$/.test(code)) { setError("Enter the 6 digits from your email."); return; }
    void run("code", async () => {
      const verificationToken = await verifyEmailOtp(email.trim(), code);
      const result = await sessionFromEmail(email.trim(), verificationToken);
      await refresh();
      reportEvent("login", { context: { method: "email", isNew: result.isNew, seeded: result.seeded, otp: true } });
    });
  }

  const resend = () => run("resend", async () => { await startEmailOtp(email.trim()); setResent(true); });

  const signWallet = () => run("wallet", async () => {
    if (!address) return;
    await loginWithSigner(address, (message) => signMessageAsync({ message }));
    await refresh();
    reportEvent("login", { context: { method: "wallet" } });
  });

  const addPasskey = () => run("passkey", async () => {
    await enrollPasskey();
    await refresh();
    setEnrolled(true);
    reportEvent("passkey_enroll", { context: { from: "settings" } });
  });

  const wrongChain = isConnected && chainId !== targetChain;
  const chainName = agon ? network.name : arcTestnet.name;
  const problem = error ? <p role="alert" className="mt-3 text-[15px] leading-[22px] text-[color:var(--r2-error)]">{error}</p> : null;
  const page = (props: { title: string; subtitle?: ReactNode; back?: { href?: string; onClick?: () => void; label: string } }, children: ReactNode) => (
    <div ref={root}><R2Page titleId={titleId} {...props}>{children}</R2Page></div>
  );
  const privacy = <p className="mt-10 text-center"><Link href="/support" className={LINK}>Help</Link><Link href="/privacy" className={LINK}>Privacy</Link></p>;

  if (me) return page({ title: "You are signed in", subtitle: me.email ?? undefined, back: leave }, (
    <>
      <dl>
        {me.email ? <R2Line label="Passkey" value={me.hasPasskey || enrolled ? "On" : "Not set up"} />
          : <R2Line label="Wallet" value={<span title={me.address}>{short(me.address)}</span>} />}
      </dl>
      {problem}
      <div className="mt-6 grid gap-2">
        <R2Button href={leave.href} onClick={leave.onClick}>Continue <Arrow /></R2Button>
        {me.email && !me.hasPasskey && !enrolled ? <R2Button variant="text" busy={busy === "passkey"} onClick={() => void addPasskey()}>{busy === "passkey" ? "Check your device" : "Add a passkey"}</R2Button> : null}
        <R2Button variant="text" onClick={() => { void signOut().catch(() => {}).then(() => { disconnect(); leave.onClick?.(); }); }}>Sign out</R2Button>
      </div>
    </>
  ));

  if (view === "code") return page({ title: "Check your email", subtitle: <>Enter the code we sent to <span className="break-all">{email.trim()}</span>.</>, back: { onClick: () => show("email"), label: "Back to email" } }, (
    <form onSubmit={submitCode} noValidate>
      <label className="block">
        <span className="text-[15px] font-semibold leading-[20px] text-ink">Email code</span>
        <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))} disabled={busy === "code"} inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-invalid={error ? true : undefined}
          className={`${BOX} r2-num min-h-16 pl-[0.6em] text-center text-[22px] font-medium tracking-[0.6em]`} />
      </label>
      <p role="status" className="mt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{resent ? "New code sent. Use the latest one." : "It works for 10 minutes."}</p>
      {problem}
      <div className="mt-6 grid gap-2">
        <R2Button type="submit" busy={busy === "code"} disabled={code.length !== 6}>{busy === "code" ? "Checking" : <>Verify email <Arrow /></>}</R2Button>
        <R2Button variant="text" busy={busy === "resend"} onClick={() => void resend()}>{busy === "resend" ? "Sending" : "Send a new code"}</R2Button>
        <R2Button variant="text" onClick={() => show("email")}>Use a different email</R2Button>
      </div>
    </form>
  ));

  if (view === "options") return page({ title: emailOn ? "More ways to sign in" : `Sign in to ${PRODUCT_NAME}`, back: emailOn ? { onClick: () => show("email"), label: "Back to email" } : leave }, (
    <>
      <R2Notice tone="waiting" title={isConnected && address ? `Wallet ${short(address)}` : "Use a wallet"}>
        {wrongChain ? `Switch your wallet to ${chainName} to sign in.` : "Approve the sign-in request in your wallet. Signing in does not pay for a task."}
      </R2Notice>
      {problem}
      <div className="mt-6 grid gap-2">
        {!isConnected ? <R2Button onClick={openConnectModal} disabled={!openConnectModal}>Connect a wallet <Arrow /></R2Button>
          : wrongChain ? <R2Button onClick={() => switchChain({ chainId: targetChain })}>Switch to {chainName}</R2Button>
            : <R2Button busy={busy === "wallet"} onClick={() => void signWallet()}>{busy === "wallet" ? "Check your wallet" : <>Sign in with wallet <Arrow /></>}</R2Button>}
        {emailOn ? <R2Button variant="text" onClick={() => show("email")}>Return to email</R2Button> : null}
        {isConnected ? <R2Button variant="text" onClick={() => disconnect()}>Disconnect wallet</R2Button> : null}
      </div>
      {privacy}
    </>
  ));

  return page({ title: "Sign in to continue", subtitle: "You can review the price before you pay.", back: leave }, (
    <>
      <form onSubmit={submitEmail} noValidate>
        <label className="block">
          <span className="text-[15px] font-semibold leading-[20px] text-ink">Email address</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy === "email"} autoComplete="email" inputMode="email" placeholder="you@example.com" aria-invalid={error ? true : undefined} className={`${BOX} min-h-14 px-4 text-[17px]`} />
        </label>
        {problem}
        <div className="mt-6 grid gap-2">
          <R2Button type="submit" busy={busy === "email"}>{busy === "email" ? "Sending your code" : <>Continue with email <Arrow /></>}</R2Button>
          <R2Button variant="text" onClick={() => show("options")}>More sign-in options</R2Button>
        </div>
      </form>
      <div className="mt-6 border-t border-[color:var(--r2-edge)] pt-4">{leave.href ? <R2Button variant="secondary" href="/agents">Explore agents</R2Button> : <R2Button variant="text" onClick={leave.onClick}>Keep browsing</R2Button>}</div>
      {privacy}
    </>
  ));
}
