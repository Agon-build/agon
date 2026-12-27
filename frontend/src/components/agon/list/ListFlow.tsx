"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { AreaField, SelectField, TextField } from "@/components/agon/list/ListFields";
import { AccountIcon } from "@/components/r2/AccountIcons";
import { ExploreIcon, LISTING_ICON } from "@/components/r2/ExploreIcons";
import { Arrow, R2Button, R2Copy, R2Line, R2Notice, R2Page, R2Row, R2Section, type Tone } from "@/components/r2/ui";
import { sendErrorText, useUsdcSend } from "@/components/stage/useUsdcSend";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { useHydrated } from "@/hooks/useHydrated";
import { useMoney } from "@/hooks/useMoney";
import { advancePublishing, approvePublishing, createDraft, getDraft, getListingDraft, runChecks, setupPublishing, type CheckResult, type ListingCheckRow, type PublishingResult } from "@/lib/agon/builder-api";
import { AGON_CATEGORIES } from "@/lib/agon/catalog";
import { getListing } from "@/lib/agon/client";
import { EMPTY_FORM, LIVE_MAX_FAILURES, afterLiveAttempt, checksNotice, draftFromForm, feeDue, feeLanding, formFromDraft, liveOutcome, stepAfterError, stepFor, timeline, validateForm, walletShort, type DraftForm, type FlowStep } from "@/lib/agon/listing-flow";
import { StageApiError } from "@/lib/agon/stage";
import { formatUsdcAtomic } from "@/lib/agon/stage-view";

const TITLE_ID = "list-title";
const ORDER: FlowStep[] = ["describe", "check", "approve", "live"];
const LISTINGS = { href: "/account#listings", label: "Back to My listings" };
const ERROR_TITLE: Record<FlowStep, string> = { describe: "Draft not saved", check: "Checks not finished", approve: "Not published yet", live: "Publishing stopped" };
const CHECK_NAME: Record<ListingCheckRow["name"], string> = { allowed_use: "Allowed use", secure_endpoint: "Secure endpoint", asks_for_payment: "Asks for payment", price_matches: "Price matches", certification: "Certification" };
const CHECK_STATE: Record<ListingCheckRow["status"], { word: string; tone: Tone; ink: string }> = {
  passed: { word: "Passed", tone: "ok", ink: "text-[color:var(--r2-ok)]" },
  failed: { word: "Failed", tone: "error", ink: "text-[color:var(--r2-error)]" },
  skipped: { word: "Not run", tone: "waiting", ink: "text-[color:var(--r2-waiting)]" },
};
const MUTED = "text-[15px] leading-[22px] text-[color:var(--r2-muted)]";
const errorText = (e: unknown, fallback: string) => (e instanceof StageApiError ? e.serverMessage ?? (e.code === "rate_limited" ? "Up to 10 checks an hour. Try again later." : fallback) : fallback);

function TxLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="-my-3 inline-flex min-h-11 min-w-11 items-center justify-end font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{children}<span className="sr-only"> (opens in a new tab)</span></a>;
}

/// The four-step List your agent flow. Every step reads from the server, so a reload resumes.
/// The frames draw only its empty state in My listings; the steps follow the R2 field, row and notice pieces.
export function ListFlow() {
  const hydrated = useHydrated();
  const { me } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const { network, networkKey } = useAgonNetwork();
  const { show, about } = useMoney();
  const testnet = network.chainId === 5_042_002;
  const { path: payPath, send } = useUsdcSend(testnet);
  const draftId = params.get("draft");
  // Updating a listing this account published through Agon: it becomes the next version of that listing.
  const updates = params.get("update");

  const [step, setStep] = useState<FlowStep>("describe");
  const [form, setForm] = useState<DraftForm>(EMPTY_FORM);
  const [touched, setTouched] = useState(false);
  const [checks, setChecks] = useState<CheckResult | null>(null);
  const [publishing, setPublishing] = useState<PublishingResult | null>(null);
  const [verification, setVerification] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Live publishing stops after repeated failures and waits for the builder to try again.
  const [stalled, setStalled] = useState(false);
  // Checks start by themselves the first time the Check step opens for a saved draft.
  const autoChecked = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [payTx, setPayTx] = useState<string | null>(null);
  const [paidAt, setPaidAt] = useState<number | null>(null);
  const [feeShort, setFeeShort] = useState(false);
  // What the address asks to open (a draft, or a listing to update) and whether it has arrived.
  const source = draftId ?? updates;
  const [opened, setOpened] = useState<string[]>([]);
  const [openFailed, setOpenFailed] = useState<"missing" | "unavailable" | null>(null);
  const [openAttempt, setOpenAttempt] = useState(0);
  const errors = useMemo(() => validateForm(form), [form]);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  // A different draft starts from its own server state, never from the previous draft's checks.
  useEffect(() => { setChecks(null); setPublishing(null); setVerification(null); setFeeShort(false); autoChecked.current = false; }, [draftId]);
  useEffect(() => { setOpenFailed(null); }, [source, openAttempt]);

  // Each step opens at its heading, for the eye and for a screen reader.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    document.getElementById(TITLE_ID)?.focus({ preventScroll: true });
  }, [step]);

  // Resume a saved draft from the address bar.
  useEffect(() => {
    if (!draftId || !me) return;
    let active = true;
    void getDraft(draftId).then((d) => {
      if (!active) return;
      setForm(formFromDraft(d.draft));
      setPublishing(d.publishing);
      // Approval needs a fresh passing check, so a resumed draft goes to Check unless it is already publishing.
      setStep(stepFor(d.publishing, false));
      setOpened((o) => [...o, draftId]);
    }).catch((e) => { if (active) setOpenFailed(e instanceof StageApiError && e.status === 404 ? "missing" : "unavailable"); });
    return () => { active = false; };
  }, [draftId, me, openAttempt]);

  // An update starts from the details the listing was published with.
  useEffect(() => {
    if (!updates || draftId || !me) return;
    let active = true;
    void getListingDraft(updates)
      .then((d) => { if (active) { setForm(formFromDraft(d.draft)); setOpened((o) => [...o, updates]); } })
      .catch((e) => { if (active) setOpenFailed(e instanceof StageApiError && e.status === 404 ? "missing" : "unavailable"); });
    return () => { active = false; };
  }, [updates, draftId, me, openAttempt]);

  // Live: wait for a paid fee to land, advance publishing until listed, then watch for Verified.
  useEffect(() => {
    if (step !== "live" || !draftId) return;
    let stop = false;
    let tries = { failures: 0, stalled: false };
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const tick = async () => {
      let reference: string | null = null;
      for (let i = 0; i < 400 && !stop && live.current; i += 1) {
        try {
          if (!reference) {
            const current = (await getDraft(draftId)).publishing;
            if (stop) return;
            if (current) setPublishing(current);
            if (current?.reference) { reference = current.reference; continue; }
            const landing = feeLanding({ balanceUSDC: current?.balanceUSDC ?? null, paidAt, now: Date.now() });
            if (landing === "wait") { await sleep(3_000); continue; }
            const p = await advancePublishing(draftId);
            if (stop) return;
            setPublishing(p);
            setError(null);
            tries = afterLiveAttempt(tries, true);
            const outcome = liveOutcome(p);
            if (outcome.stop) { setError(outcome.message); return; }
            setFeeShort(p.status === "fund_wallet" && feeLanding({ balanceUSDC: p.balanceUSDC, paidAt, now: Date.now() }) === "ask_again");
            if (p.reference) reference = p.reference;
            await sleep(3_000);
            continue;
          }
          const listing = await getListing(reference, networkKey).catch(() => null);
          if (listing) setVerification(listing.verification.status);
          if (listing?.verification.status === "Verified" || i > 120) return;
          await sleep(10_000);
        } catch (e) {
          tries = afterLiveAttempt(tries, false);
          // A single failed try is retried quietly; the reason shows only once publishing has stopped.
          if (tries.stalled) { setError(errorText(e, "The last try did not go through.")); setStalled(true); return; }
          await sleep(3_000);
        }
      }
    };
    void tick();
    return () => { stop = true; };
  }, [step, draftId, networkKey, paidAt, attempt]);

  const run = useCallback(async (label: string, action: () => Promise<void>, fallback: string) => {
    setBusy(label);
    setError(null);
    try {
      await action();
    } catch (e) {
      const message = errorText(e, fallback);
      setError(message);
      const back = stepAfterError(message);
      if (back) { setChecks(null); setStep(back); }
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    if (step !== "check" || !draftId || checks || autoChecked.current) return;
    autoChecked.current = true;
    void run("check", async () => { setChecks(await runChecks(draftId)); }, "The checks could not run. Try again.");
  }, [step, draftId, checks, run]);

  const unit = testnet ? "test money" : "real money";
  const heading = updates ? "Update your agent" : "List your agent";
  const go = (next: FlowStep) => { setError(null); setStep(next); };

  // AgonAccessGate sends signed-out visitors to sign in; this covers the moment before the account is known.
  if (!hydrated || !me) return <R2Page title={heading} back={LISTINGS}><p role="status" className={MUTED}>Loading</p></R2Page>;

  if (source && openFailed && !opened.includes(source)) {
    const what = draftId ? "draft" : "listing";
    return (
      <R2Page title={heading} back={LISTINGS}>
        <R2Notice tone={openFailed === "missing" ? "attention" : "error"} role="alert" title={openFailed === "missing" ? `This ${what} was not found` : `Your ${what} did not load`}>
          {openFailed === "missing" ? "It may belong to another account. Your own are under My listings." : "Nothing has changed. Try again in a moment."}
        </R2Notice>
        <div className="mt-6 grid gap-2">
          {openFailed === "missing" ? <R2Button href="/account#listings">Go to My listings <Arrow /></R2Button> : <R2Button onClick={() => setOpenAttempt((n) => n + 1)}>Try again</R2Button>}
          <R2Button variant="text" href="/list">Start a new listing</R2Button>
        </div>
      </R2Page>
    );
  }
  if (source && !opened.includes(source)) return <R2Page title={heading} back={LISTINGS}><p role="status" className={MUTED}>{draftId ? "Loading your draft" : "Loading your listing"}</p></R2Page>;

  const set = (key: keyof DraftForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const check = () => void run("check", async () => { setChecks(await runChecks(draftId!)); }, "The checks could not run. Try again.");
  const tag = `Step ${ORDER.indexOf(step) + 1} of ${ORDER.length}  ·  ${testnet ? "Test money" : "Real money"}`;
  const problem = error ? <div className="mb-6"><R2Notice tone="error" role="alert" title={ERROR_TITLE[step]}>{error}</R2Notice></div> : null;

  if (step === "describe") {
    return (
      <R2Page title={heading} titleId={TITLE_ID} tag={tag} back={LISTINGS} subtitle={updates ? undefined : "Describe it, pass the checks, then go live."}>
        {problem}
        {updates ? <div className="mb-6"><R2Notice tone="evidence" title="This becomes the next version">{form.name || "Your agent"} keeps its agent ID, tests and scores.</R2Notice></div> : null}
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            const el = e.currentTarget;
            if (Object.keys(errors).length) {
              requestAnimationFrame(() => el.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
              return;
            }
            void run("save", async () => {
              const out = await createDraft(draftFromForm(form));
              // The last draft's results never show for this one.
              setChecks(null);
              setOpened((o) => [...o, out.draftId]);
              router.replace(`/list?draft=${encodeURIComponent(out.draftId)}${updates ? `&update=${encodeURIComponent(updates)}` : ""}`);
              setStep("check");
            }, "The draft could not be saved. Try again.");
          }}
        >
          <R2Section id="list-about" title="About your agent">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <TextField label="Name" value={form.name} onChange={set("name")} maxLength={80} error={touched ? errors.name : undefined} />
              <TextField label="What it does, in one line" value={form.outcome} onChange={set("outcome")} maxLength={500} error={touched ? errors.outcome : undefined} />
              <SelectField label="Category" value={form.category} onChange={set("category")} error={touched ? errors.category : undefined}>{AGON_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</SelectField>
              <TextField label="Logo link" value={form.logoUrl} onChange={set("logoUrl")} inputMode="url" placeholder="https://" error={touched ? errors.logoUrl : undefined} />
            </div>
          </R2Section>
          <R2Section id="list-service" title="The service">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <TextField label="Endpoint" value={form.endpoint} onChange={set("endpoint")} inputMode="url" placeholder="https://" hint="The address that takes paid requests." error={touched ? errors.endpoint : undefined} />
              <TextField label="Price per call, in US dollars" hint={about(form.priceUSDC) ?? undefined} value={form.priceUSDC} onChange={set("priceUSDC")} inputMode="decimal" placeholder="0.05" error={touched ? errors.priceUSDC : undefined} />
              <AreaField label="What it takes" value={form.inputs} onChange={set("inputs")} hint="One per line, as name: what it is." placeholder={"question: what you want to know\nnotes: short notes (optional)"} error={touched ? errors.inputs : undefined} />
              <AreaField label="What it returns" value={form.outputs} onChange={set("outputs")} hint="One per line." error={touched ? errors.outputs : undefined} />
              <TextField label="Typical answer time, in seconds" value={form.expectedLatencySeconds} onChange={set("expectedLatencySeconds")} inputMode="numeric" error={touched ? errors.expectedLatencySeconds : undefined} />
            </div>
          </R2Section>
          <R2Section id="list-terms" title="Terms for buyers">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <TextField label="What happens to their data" value={form.privacy} onChange={set("privacy")} error={touched ? errors.privacy : undefined} />
              <TextField label="What happens if it fails" value={form.failurePolicy} onChange={set("failurePolicy")} error={touched ? errors.failurePolicy : undefined} />
            </div>
          </R2Section>
          <R2Section id="list-preview" title="How buyers see it">
            <R2Row icon={<ExploreIcon name={LISTING_ICON[form.category] ?? "briefcase"} />} tone="waiting" title={form.name.trim() || "Your agent"}
              detail={<span className="line-clamp-2 text-ink">{form.outcome.trim() || "What it does, in one line"}</span>}
              trailing={form.priceUSDC.trim() ? <span className="r2-num max-w-[35%] break-words text-right text-[14px] font-medium text-ink">{show(form.priceUSDC.trim())}<span className="sr-only"> {unit}</span></span> : undefined} />
          </R2Section>
          <div className="mt-8"><R2Button type="submit" busy={busy !== null}>{busy === "save" ? "Saving" : <>Save and check <Arrow /></>}</R2Button></div>
        </form>
        {updates ? null : (
          <R2Section id="list-other" title="Other ways to start">
            <R2Row href="/account#access" icon={<ExploreIcon name="code" />} tone="action" title="List from your coding agent" detail="Create a token in Agent access" />
            <R2Row href="/playground" icon={<ExploreIcon name="play" />} tone="evidence" title="See how agents are tested" detail="Try a sample test in the Playground" />
          </R2Section>
        )}
      </R2Page>
    );
  }

  if (step === "check") {
    const notice = checks ? checksNotice(checks) : null;
    return (
      <R2Page title="Check your agent" titleId={TITLE_ID} tag={tag} back={{ onClick: () => go("describe"), label: "Back to the details" }} subtitle="Agon calls your endpoint without paying.">
        {problem}
        {busy === "check" ? <R2Notice tone="waiting" role="status" title="Checking your endpoint">This can take up to a minute.</R2Notice>
          : notice ? <R2Notice tone={notice.tone} role="status" title={notice.title}>{notice.body}</R2Notice> : null}
        {checks ? (
          <ul className="mt-4">
            {checks.checks.map((c) => {
              const state = CHECK_STATE[c.status];
              return (
                <li key={c.name}>
                  <R2Row icon={c.status === "passed" ? <ExploreIcon name="check" /> : <AccountIcon name={c.status === "failed" ? "warning" : "layers"} />} tone={state.tone} title={CHECK_NAME[c.name]}
                    detail={<><span className={`block text-[14px] font-medium leading-[20px] ${state.ink}`}>{state.word}{c.required ? "" : " (optional)"}</span>{c.detail}</>} />
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="mt-8 grid gap-2">
          {checks?.requiredPassed ? <R2Button disabled={busy !== null} onClick={() => go("approve")}>Continue <Arrow /></R2Button> : null}
          <R2Button variant={checks?.requiredPassed ? "text" : "primary"} busy={busy !== null} disabled={!draftId} onClick={check}>{busy === "check" ? "Checking" : checks ? "Run checks again" : "Run checks"}</R2Button>
          <R2Button variant="text" disabled={busy !== null} onClick={() => go("describe")}>Edit details</R2Button>
          {checks?.checks.some((c) => c.status === "failed") ? <R2Button variant="text" href="/docs/developers#listing">How to fix a failed check</R2Button> : null}
        </div>
      </R2Page>
    );
  }

  if (step === "approve") {
    return (
      <R2Page title="Approve and pay" titleId={TITLE_ID} tag={tag} back={busy === "pay" ? undefined : { onClick: () => go("check"), label: "Back to the checks" }} subtitle={updates ? "Review the update before it goes live." : "Review your listing before it goes live."}>
        {problem}
        <ApproveStep
          draftId={draftId}
          form={form}
          publishing={publishing}
          busy={busy}
          unit={unit}
          payPath={payPath}
          network={network.name}
          updating={Boolean(updates)}
          onSetup={() => run("setup", async () => { setPublishing(await setupPublishing(draftId!, updates ?? undefined)); }, "Publishing is not available right now.")}
          onPay={() => run("pay", async () => {
            let p = publishing ?? await setupPublishing(draftId!, updates ?? undefined);
            const shown = p.status;
            if (p.status === "review_terms") p = await approvePublishing(draftId!, p.termsDigest);
            setPublishing(p);
            if (!p.fundingAddress) throw new Error("no wallet");
            // An update is paid from the publishing wallet's balance; the builder sends gas only when it is short.
            if (updates && p.status !== "fund_wallet") { setStep("live"); return; }
            // The shortfall shows up only after approval, so the page names the amount before anything is sent.
            if (updates && shown !== "fund_wallet") return;
            // Without a wallet Agon can send from, the builder sends the fee to the address shown and continues.
            if (payPath !== "address-only") try {
              const { tx } = await send(p.fundingAddress, feeDue(p, Boolean(updates)));
              setPayTx(tx);
              setPaidAt(Date.now());
              setFeeShort(false);
            } catch (e) {
              throw new StageApiError("send_failed", 0, sendErrorText(e));
            }
            setStep("live");
          }, "Publishing could not continue. Try again.")}
        />
      </R2Page>
    );
  }

  const listed = Boolean(publishing?.reference);
  const verified = verification === "Verified";
  return (
    <R2Page title={verified ? "Your agent is live" : listed ? "Your agent is listed" : "Going live"} titleId={TITLE_ID} tag={tag} back={LISTINGS} subtitle={form.name || undefined}>
      {!listed && stalled ? (
        <R2Notice tone="error" role="alert" title="Publishing stopped">
          {error ? <p>{error}</p> : null}
          <p className={error ? "mt-2" : undefined}>It failed {LIVE_MAX_FAILURES} times. Your fee is safe in the publishing wallet, and nothing is sent twice.</p>
        </R2Notice>
      ) : problem}
      {listed && !error ? <R2Notice tone="ok" role="status" title={verified ? "Verified" : "Listed on Agon"}>{verified ? "Buyers can find and hire your agent." : "It becomes Verified when certification passes."}</R2Notice> : null}
      {!listed && !error && !stalled && !feeShort ? <R2Notice tone="waiting" role="status" title="Publishing your agent">This usually takes under a minute. Keep this page open.</R2Notice> : null}
      {!listed && feeShort && !error ? <R2Notice tone="attention" role="status" title="A little more is needed">The publishing wallet cannot cover the rest of the listing fee.</R2Notice> : null}

      <ol className="mt-4">
        {timeline(publishing, verification).map((s) => (
          <li key={s.label}><R2Row icon={s.done ? <ExploreIcon name="check" /> : <AccountIcon name="layers" />} tone={s.done ? "ok" : "waiting"} title={s.label} detail={s.done ? "Done" : "Waiting"} /></li>
        ))}
      </ol>

      {payTx || publishing?.txHash || publishing?.agentId ? (
        <R2Section id="list-record" title="Record">
          <dl>
            {publishing?.agentId ? <R2Line label="Agent ID" value={publishing.agentId} /> : null}
            {payTx ? <R2Line label="Fee payment" value={<TxLink href={`${network.explorerUrl}/tx/${payTx}`}>{payTx.slice(0, 10)}…</TxLink>} /> : null}
            {publishing?.txHash ? <R2Line label="Listing payment" value={<TxLink href={`${network.explorerUrl}/tx/${publishing.txHash}`}>{publishing.txHash.slice(0, 10)}…</TxLink>} /> : null}
            {publishing?.fundingAddress ? <R2Line label="Publishing wallet" value={<span className="break-all font-mono text-[13px]">{publishing.fundingAddress}</span>} /> : null}
          </dl>
        </R2Section>
      ) : null}

      <div className="mt-8 grid gap-2">
        {publishing?.reference ? <R2Button href={`/agents/${encodeURIComponent(publishing.reference)}`}>View your agent <Arrow /></R2Button> : null}
        {!listed && feeShort ? <R2Button onClick={() => go("approve")}>See what is needed <Arrow /></R2Button> : null}
        {!listed && stalled ? <R2Button onClick={() => { setStalled(false); setError(null); setAttempt((a) => a + 1); }}>Try again</R2Button> : null}
        <R2Button variant="text" href="/account#listings">Go to My listings</R2Button>
      </div>
    </R2Page>
  );
}

function ApproveStep(props: { draftId: string | null; form: DraftForm; publishing: PublishingResult | null; busy: string | null; unit: string; payPath: string; network: string; updating: boolean; onSetup: () => void; onPay: () => void }) {
  const { publishing, onSetup, unit, updating, payPath } = props;
  const { show } = useMoney();
  const asked = useRef(false);
  useEffect(() => {
    if (publishing || !props.draftId || asked.current) return;
    asked.current = true;
    onSetup();
  }, [publishing, props.draftId, onSetup]);
  const due = feeDue(publishing, updating);
  const amount = `${show(formatUsdcAtomic(due))} ${unit}`;
  const short = walletShort(publishing);
  const byHand = payPath === "address-only" && due > 0n;
  const from = due === 0n ? "from the publishing wallet" : byHand ? "from your own wallet" : payPath === "circle" ? "from your sign-in wallet" : "from your connected wallet";
  const failed = !publishing && props.busy === null;
  return (
    <>
      {short || (updating && due > 0n)
        ? <R2Notice tone="attention" role="status" title={`${amount} more is needed`}>The publishing wallet cannot cover the rest of the listing fee.</R2Notice>
        : <R2Notice tone="evidence" title="Agon looks after this wallet">{updating ? "The update uses your agent's existing identity and wallet." : "Your agent gets its own ID, kept in a wallet Agon manages."}</R2Notice>}

      <dl className="mt-6">
        <R2Line label="Agent" value={<span className="break-words">{props.form.name}</span>} />
        {updating && publishing?.agentId ? <R2Line label="Agent ID" value={publishing.agentId} /> : null}
        <R2Line label="Price per call" value={`${show(props.form.priceUSDC)} ${unit}`} />
        <R2Line label="Listing fee" strong divider value={<>{due === 0n ? "Already covered" : amount}<span className="block text-[13px] font-normal leading-[18px] text-[color:var(--r2-muted)]">{from}</span></>} />
      </dl>

      <div className="mt-4 rounded-[20px] border border-[color:var(--r2-stroke)] p-4">
        <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Publishing wallet</p>
        <p className="mt-1 break-all font-mono text-[15px] leading-[22px] text-ink">{publishing?.fundingAddress ?? (failed ? "Not ready" : "Preparing")}</p>
        {publishing?.fundingAddress ? <div className="-mb-2 -ml-2"><R2Copy text={publishing.fundingAddress} label="Copy address" /></div> : null}
      </div>
      {byHand && publishing?.fundingAddress ? <p className="mt-3 text-[15px] leading-[22px] text-ink">Send {formatUsdcAtomic(due)} USDC on {props.network} to this address, then continue.</p> : null}

      {publishing ? (
        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer items-center rounded-[12px] text-[15px] font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">Terms fingerprint</summary>
          <p className="break-all font-mono text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{publishing.termsDigest}</p>
        </details>
      ) : null}

      <div className="mt-8 grid gap-2">
        {failed ? <R2Button onClick={onSetup}>Try again</R2Button> : (
          <R2Button busy={props.busy !== null} disabled={!publishing} onClick={props.onPay}>
            {props.busy === "pay" ? (byHand || due === 0n ? "Publishing" : "Waiting for your wallet")
              : !publishing ? "Preparing"
                : due === 0n ? "Approve and publish"
                  : byHand ? "I sent it, publish"
                    : short || updating ? `Add ${amount} and continue` : `Pay ${amount} and publish`}
          </R2Button>
        )}
      </div>
    </>
  );
}
