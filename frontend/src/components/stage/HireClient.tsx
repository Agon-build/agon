"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { CategorySelect } from "@/components/stage/CategorySelect";
import { LiveMarkets } from "@/components/stage/LiveMarkets";
import { ChoiceList } from "@/components/stage/ChoiceList";
import { Composer } from "@/components/stage/Composer";
import { RatePanel } from "@/components/stage/RatePanel";
import { Pager } from "@/components/redesign/Pager";
import { Arrow, R2Button, R2Notice, R2Row } from "@/components/r2/ui";
import { QuoteCard } from "@/components/stage/QuoteCard";
import { RouteCard } from "@/components/stage/RouteCard";
import { RunView } from "@/components/stage/RunView";
import { StageShell } from "@/components/stage/StageShell";
import { TermsPanel } from "@/components/stage/TermsPanel";
import { TopUpPanel } from "@/components/stage/TopUpPanel";
import { HomeChoices } from "@/components/r2/HomeChoices";
import { useLiveJob } from "@/components/stage/useLiveJob";
import { useNow } from "@/components/stage/useNow";
import { LoginButton } from "@/components/pengu/LoginButton";
import { useAuth } from "@/hooks/useAuth";
import { confirmHire, getCategories, getHistory, getStageConfig, getWallet, quoteRoute, routeDirect, routeRequest, StageApiError } from "@/lib/agon/stage";
import { presentListing } from "@/lib/agon/catalog";
import { getListing, inspectManifest } from "@/lib/agon/client";
import { canAfford } from "@/lib/agon/hire-panel";
import { hasFee, mainnetInView, mergeAnswers, sourcesNote } from "@/lib/agon/route-view";
import { clarifyFor, unitFor } from "@/lib/agon/explore-r2";
import { askRefusalText, CHOICES_COPY, confirmFailureText, hireHeading, showConfirmError } from "@/lib/agon/stage-copy";
import type { AskResponse, ChoiceGroups, HireCategory, HireCategoryId, HistoryItem, RoutePick, RouteSourceStatus, StageConfig, StageWallet } from "@/lib/agon/stage-types";
import { receiptRowText } from "@/lib/agon/receipt-r2";
import { hireLabel, hireStateText, isTerminal } from "@/lib/agon/stage-view";

type Quote = Extract<AskResponse, { ok: true }>;
/// Agon's pick for a request, before the exact price is asked for.
/// The choices for a request or a browsed category; typed is null when the person browsed.
type Choices = { kind: "choices"; question: string; typed: string | null; routeId: string; category: HireCategoryId; groups: ChoiceGroups; sources: RouteSourceStatus[]; busy: boolean };
type Routed = { kind: "routed"; question: string; routeId: string; pick: RoutePick; alternatives: RoutePick[]; missing: string[]; prompt: string | null; busy: boolean; answers: Record<string, string>; note: string | null; choices?: Choices };
type Mode =
  | { kind: "idle" }
  | { kind: "quoting"; question: string }
  | Choices
  | Routed
  | { kind: "quote"; question: string; quote: Quote; back?: Routed }
  | { kind: "refused"; question: string; maxPrice: string | null; code: string; amount?: string; network?: "arc-testnet" | "arc"; back?: Routed; note?: string | null }
  | { kind: "run"; jobId: string; question: string | null; paying: boolean; confirmError: string | null; mainnet: boolean };

export function HireClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { me, refresh } = useAuth();
  const now = useNow();
  const resumeJob = params?.get("job") ?? null;
  // An agent the person chose on its page: their task goes to it, with no routing fee.
  const agentRef = params?.get("agent") ?? null;
  const [agentName, setAgentName] = useState<string | null>(null);
  const stageQuery = params?.get("stage") === "1" ? "&stage=1" : "";
  const [config, setConfig] = useState<StageConfig | null>(null);
  const [wallet, setWallet] = useState<StageWallet | null>(null);
  const [mainnetWallet, setMainnetWallet] = useState<StageWallet | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyMore, setHistoryMore] = useState(false);
  const [categories, setCategories] = useState<HireCategory[]>([]);
  useEffect(() => { getCategories().then(setCategories).catch(() => setCategories([])); }, []);
  const [mode, setMode] = useState<Mode>(resumeJob ? { kind: "run", jobId: resumeJob, question: null, paying: false, confirmError: null, mainnet: false } : { kind: "idle" });
  // The page follows the address: a job link opens that job, and HIRE in the nav (no job)
  // leaves a finished job for a fresh start. A payment in flight is never left this way.
  useEffect(() => {
    setMode((m) => {
      if (resumeJob) return m.kind === "run" && m.jobId === resumeJob ? m : { kind: "run", jobId: resumeJob, question: null, paying: false, confirmError: null, mainnet: false };
      return m.kind === "run" && !m.paying ? { kind: "idle" } : m;
    });
  }, [resumeJob]);
  const { live, error: liveError } = useLiveJob(mode.kind === "run" ? mode.jobId : null, { active: mode.kind === "run" && mode.paying });

  const canAct = Boolean(me) || Boolean(config?.preview);
  const refreshWallet = useCallback(() => {
    if (!canAct) return;
    getWallet().then(setWallet).catch(() => setWallet(null));
    getHistory(historyPage, 5).then((h) => { setHistory(h.items); setHistoryMore(h.hasMore); }).catch(() => { setHistory([]); setHistoryMore(false); });
  }, [canAct, historyPage]);

  useEffect(() => {
    getStageConfig().then(setConfig).catch(() => setConfig(null));
  }, []);
  useEffect(() => { refreshWallet(); }, [refreshWallet]);
  useEffect(() => {
    if (!agentRef) { setAgentName(null); return; }
    setAgentName(null);
    let live = true;
    // The catalog may return the listing without its service file; read the file for the name, as the agent page does.
    getListing(agentRef)
      .then(async (l) => {
        if (l.manifest.body !== undefined) return presentListing(l).name;
        const read = await inspectManifest(l.manifest.uri).catch(() => null);
        return presentListing(read?.validation.ok ? { ...l, manifest: { ...l.manifest, body: read.body } } : l).name;
      })
      .then((name) => { if (live) setAgentName(name); })
      .catch(() => { if (live) setAgentName("this agent"); });
    return () => { live = false; };
  }, [agentRef]);

  const refreshMainnet = useCallback(() => { getWallet("arc").then(setMainnetWallet).catch(() => {}); }, []);

  // Agon reads the request and picks: forecasts go to the Lead, anything else to the best fit across Agon and Circle.
  async function ask(question: string, maxPrice: string | null, category?: HireCategoryId, typed: string | null = question) {
    setMode({ kind: "quoting", question });
    try {
      const routed = agentRef ? await routeDirect(agentRef, question) : await routeRequest(typed, category);
      if (routed.kind === "choices") {
        setMode({ kind: "choices", question, typed, routeId: routed.routeId, category: routed.category, groups: routed.groups, sources: routed.sources, busy: false });
        if (routed.groups.outside.length > 0) refreshMainnet();
      } else if (routed.kind === "pick") {
        setMode({ kind: "routed", question, routeId: routed.routeId, pick: routed.pick, alternatives: routed.alternatives, missing: [], prompt: null, busy: false, answers: {}, note: sourcesNote(routed.sources) });
        if (routed.pick.network === "arc" || routed.alternatives.some((a) => a.network === "arc")) refreshMainnet();
      } else if (routed.kind === "none") {
        setMode({ kind: "refused", question, maxPrice, code: "no_match", note: sourcesNote(routed.sources) });
      } else if (routed.kind === "lead") {
        const quote = routed as AskResponse;
        if (quote.ok && maxPrice && !canAfford(quote.total ?? quote.amount, maxPrice)) setMode({ kind: "refused", question, maxPrice, code: "over_your_max", amount: quote.total ?? quote.amount });
        else if (quote.ok) setMode({ kind: "quote", question, quote });
        else setMode({ kind: "refused", question, maxPrice, code: quote.code ?? "network_unavailable", amount: quote.amount });
      } else {
        setMode({ kind: "refused", question, maxPrice, code: routed.code });
      }
      refreshWallet();
    } catch (e) {
      const code = e instanceof StageApiError ? e.code : "network_unavailable";
      // A lapsed session: show the page signed out so the sign-in button appears.
      if (code === "unauthorized") void refresh();
      setMode({ kind: "refused", question, maxPrice, code });
    }
  }

  // The exact price for the chosen service, with the person's answer laid over the filled input.
  async function quoteRouted(prev: Routed, add?: Record<string, string>) {
    // Every answer given so far goes with each quote, so a second question never undoes the first.
    const r = { ...prev, answers: mergeAnswers(prev.answers, add), busy: false };
    setMode({ ...r, busy: true });
    try {
      const quote = await quoteRoute(r.routeId, r.pick.reference, Object.keys(r.answers).length > 0 ? r.answers : undefined);
      if (quote.ok) setMode({ kind: "quote", question: r.question, quote, back: r });
      else if (quote.code === "missing_input") setMode({ ...r, missing: quote.missing ?? [], prompt: quote.question ?? null });
      // A refusal one detail fixes (Quote compare's currency or quantity) asks for it here; nothing was charged.
      else if (quote.code && clarifyFor(quote.code)) setMode({ ...r, missing: [clarifyFor(quote.code)!.field], prompt: clarifyFor(quote.code)!.question });
      else setMode({ kind: "refused", question: r.question, maxPrice: null, code: quote.code, amount: quote.amount, network: quote.network, back: r });
    } catch (e) {
      const code = e instanceof StageApiError ? e.code : "network_unavailable";
      if (code === "unauthorized") void refresh();
      setMode({ kind: "refused", question: r.question, maxPrice: null, code, back: r });
    }
    refreshWallet();
    if (r.pick.network === "arc") refreshMainnet();
  }

  // Browse a category with nothing typed, or move a typed request to another category.
  function browse(category: HireCategoryId, typed: string | null = null) {
    const label = categories.find((c) => c.id === category)?.label ?? "Agents";
    void ask(typed ?? label, null, category, typed);
  }

  // Explore opens a category with ?category=<id>; only a category the backend offers now is browsed.
  const categoryParam = params?.get("category") ?? null;
  const [openedCategory, setOpenedCategory] = useState<string | null>(null);
  useEffect(() => {
    if (!categoryParam || !canAct || agentRef || resumeJob || openedCategory === categoryParam || mode.kind !== "idle") return;
    const found = categories.find((c) => c.id === categoryParam);
    if (!found) return;
    setOpenedCategory(categoryParam);
    browse(found.id);
  }, [categoryParam, categories, canAct]);

  function choose(c: Choices, pick: RoutePick) {
    setMode({ kind: "routed", question: c.question, routeId: c.routeId, pick, alternatives: [], missing: [], prompt: null, busy: false, answers: {}, note: null, choices: c });
    if (pick.network === "arc") refreshMainnet();
  }

  function swap(r: Routed, next: RoutePick) {
    setMode({ ...r, pick: next, alternatives: [r.pick, ...r.alternatives.filter((a) => a.reference !== next.reference)], missing: [], prompt: null, answers: {} });
    if (next.network === "arc") refreshMainnet();
  }

  function retry(m: Extract<Mode, { kind: "refused" }>) {
    if (m.back) void quoteRouted(m.back);
    else void ask(m.question, m.maxPrice);
  }

  // Signed in again after a lapsed session: ask the same question once more (once per question).
  const signInRetried = useRef<string | null>(null);
  useEffect(() => {
    if (mode.kind !== "refused" || signInRetried.current === mode.question) return;
    if (mode.code === "unauthorized" && me) {
      signInRetried.current = mode.question;
      retry(mode);
    }
  }, [me]);

  // Short wallet: watch the balance on the hire's network, and ask again once it covers the price.
  const shortOf = mode.kind === "refused" && mode.code === "insufficient_balance" && mode.amount ? mode.amount : null;
  const shortMainnet = mode.kind === "refused" && mode.network === "arc";
  const shortWallet = shortMainnet ? mainnetWallet : wallet;
  const retriedAt = useRef<string | null>(null);
  useEffect(() => {
    if (!shortOf) { retriedAt.current = null; return; }
    const poll = () => (shortMainnet ? getWallet("arc").then(setMainnetWallet) : getWallet().then(setWallet)).catch(() => {});
    poll();
    const timer = window.setInterval(poll, 4_000);
    return () => window.clearInterval(timer);
  }, [shortOf, shortMainnet]);
  useEffect(() => {
    if (mode.kind !== "refused" || !shortOf || !shortWallet || !canAfford(shortOf, shortWallet.balance)) return;
    if (retriedAt.current === shortWallet.balance) return;
    retriedAt.current = shortWallet.balance;
    retry(mode);
  }, [shortOf, shortWallet]);

  async function pay(quote: Quote, question: string) {
    if (quote.step !== "confirm_code") return;
    const mainnet = !quote.testnet;
    setMode({ kind: "run", jobId: quote.jobId, question, paying: true, confirmError: null, mainnet });
    router.replace(`/?job=${quote.jobId}${stageQuery}`, { scroll: false });
    try {
      const out = await confirmHire(quote.jobId, quote.code);
      setMode({ kind: "run", jobId: quote.jobId, question, paying: false, confirmError: out.ok ? null : out.code, mainnet });
    } catch (e) {
      setMode({ kind: "run", jobId: quote.jobId, question, paying: false, confirmError: e instanceof StageApiError ? e.code : "network_unavailable", mainnet });
    }
    refreshWallet();
    if (mainnet) refreshMainnet();
  }

  function reset() {
    setMode({ kind: "idle" });
    router.replace(agentRef ? `/?agent=${encodeURIComponent(agentRef)}` : `/${stageQuery ? "?stage=1" : ""}`, { scroll: false });
  }

  // While the payment is in flight the job can still read "quoted"; show it as paying, not as unpaid.
  const shown = live && mode.kind === "run" && mode.paying && live.phase === "quoted" ? { ...live, phase: "paying" as const } : live;
  const question = mode.kind === "idle" ? null : mode.kind === "run" ? (mode.question ?? live?.question ?? null) : mode.question;
  const heading = hireHeading(question, live?.receipt?.label ?? agentName ?? null);
  // Real money is named in the top bar while a mainnet service is on screen.
  const onMainnet = mainnetInView({
    kind: mode.kind,
    ...(mode.kind === "routed" ? { pickNetwork: mode.pick.network } : {}),
    ...(mode.kind === "quote" ? { testnet: mode.quote.testnet } : {}),
    ...(mode.kind === "refused" ? { network: mode.network } : {}),
    ...(mode.kind === "run" ? { mainnet: mode.mainnet || live?.network === "Arc" } : {}),
  });
  // Back goes one step: payment to the agent card, the agent card to the choices, else Home.
  // Locked while a request is in flight: its reply sets the next screen, so leaving would pull the person back.
  const backLocked = (mode.kind === "run" && mode.paying) || ("busy" in mode && mode.busy);
  const goBack = () => {
    if (backLocked) return;
    if (mode.kind === "quote" && mode.back) return setMode({ ...mode.back, busy: false });
    if (mode.kind === "routed" && mode.choices) return setMode(mode.choices);
    if (mode.kind === "refused" && mode.back) return setMode(mode.back.choices ?? { ...mode.back, busy: false });
    reset();
  };

  const direct = Boolean(agentRef);
  const backLabel = mode.kind === "routed" && mode.choices ? "Back to choices" : "Cancel";
  const listed = mode.kind === "choices" ? mode : mode.kind === "routed" ? mode.choices ?? null : null;
  const selected = mode.kind === "routed" ? mode.pick.reference : null;
  const start = mode.kind === "idle" || mode.kind === "quoting";
  const hasPanel = mode.kind === "routed" || mode.kind === "quote" || (mode.kind === "refused" && (mode.code === "terms_required" || Boolean(shortOf)));

  return (
    <StageShell network={config?.network ?? null} preview={config?.preview}>
      <div className="mx-auto max-w-[1280px] px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
        {/* R2 top bar (frames pay 41:2015, pending 41:2115, result 41:2169): Back, and which money this is. */}
        {!start || agentRef ? (
          <div className="flex min-h-11 items-center justify-between gap-3">
            <button type="button" onClick={goBack} disabled={backLocked} aria-label="Back" className="disabled:cursor-not-allowed disabled:text-[color:var(--r2-on-action-disabled)] -ml-2 grid size-11 place-items-center rounded-[12px] text-ink hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
              <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19 12H6M11.5 6 5.5 12l6 6" /></svg>
            </button>
            <span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{onMainnet ? "Real money" : "Test money"}</span>
          </div>
        ) : null}

        {start ? (
          agentRef ? (
          <div className="mx-auto mt-16 max-w-[800px] text-center sm:mt-20">
            <h1 className="mt-5 text-balance text-[clamp(2.4rem,5.4vw,4.25rem)] font-medium leading-[1] tracking-[-.045em] text-ink">
              {`Hire ${agentName ?? "this agent"}`}
            </h1>
            <div className="mt-6 text-left">
              <Composer disabled={mode.kind === "quoting"} signedIn={canAct} categories={[]} onSubmit={(q, max, cat) => void ask(q, max, cat)} agentName={agentName ?? "this agent"} />
            </div>
            {mode.kind === "quoting" ? <p role="status" className="mt-4 text-sm text-ink-2">{CHOICES_COPY.loading}</p> : null}
            <aside aria-labelledby="chosen-heading" className="mt-8 border border-[color:var(--hairline-strong)] bg-canvas-2 p-5 text-left">
              <h2 id="chosen-heading" className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">You chose {agentName ?? "this agent"}</h2>
              <p className="mt-3 text-sm leading-6 text-ink-2">You pay its price and no Agon routing fee. You see the price before anything is paid.</p>
              <a href={`/agents/${encodeURIComponent(agentRef)}`} className="mt-2 inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.14em] text-ink-2 underline underline-offset-4 hover:text-accent">Back to the agent</a>
            </aside>
          </div>
          ) : (
          // R2 Home (frames home 41:1093 / 38:89, home768 41:5394 / 38:4128, home1440 41:1243 / 38:3631).
          <div className="mx-auto mt-6 max-w-[880px] sm:mt-10">
            <h1 className="text-balance text-[39px] font-bold leading-[42px] tracking-[-0.02em] text-ink md:text-[53px] md:leading-[58px]">Find an agent or use a model</h1>
            <div className="mt-6">
              <Composer disabled={mode.kind === "quoting"} signedIn={canAct} categories={categories} onSubmit={(q, max, cat) => void ask(q, max, cat)} agentName={null} />
            </div>
            {mode.kind === "quoting" ? <p role="status" className="mt-4 text-sm text-ink-2">{CHOICES_COPY.loading}</p> : null}
            <HomeChoices />
          </div>
          )
        ) : null}
        {start && !agentRef ? <div className="mx-auto max-w-[880px]"><CategorySelect categories={categories} disabled={mode.kind === "quoting" || !canAct} onPick={(id) => browse(id)} /></div> : null}
        {start && !agentRef && categories.some((c) => c.id === "prediction") ? <LiveMarkets disabled={mode.kind === "quoting" || !canAct} onPick={(request) => void ask(request, null, "prediction")} /> : null}

        {!start && mode.kind !== "run" ? (
          <div className="mt-10">
            <h1 className="break-words text-balance text-[32px] font-bold leading-[36px] tracking-[-0.01em] text-ink">
              {listed && mode.kind === "choices" ? "Choose an agent" : heading.title ?? question ?? "Your hire"}
            </h1>
            {listed && mode.kind === "choices" ? <p className="mt-2 break-words text-[16px] leading-[22px] text-[color:var(--r2-muted)]">{heading.title ?? question}</p> : null}
            {heading.lines ? (
              <ul className="mt-3 space-y-1 break-all text-[13px] leading-6 text-[color:var(--r2-muted)]">
                {heading.lines.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            ) : null}
            <div className={`mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 ${hasPanel && listed ? "lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]" : ""}`}>
              <div className="min-w-0">
                {listed ? (
                  <ChoiceList
                    category={listed.category} categories={categories} groups={listed.groups} sources={listed.sources} busy={listed.busy || (mode.kind === "routed" && mode.busy)} selected={selected}
                    onChoose={(p) => choose(listed, p)} onCategory={(id) => browse(id, listed.typed)} onCancel={reset}
                  />
                ) : null}
                {mode.kind === "refused" && !shortOf && mode.code !== "terms_required" ? (
                  // R2 key "notpaid" (frame 41:5989): what stopped, in one sentence, then the way on.
                  <div className="stage-print">
                    <R2Notice tone="attention" role="alert" title={refusalTitle(mode.code)}>
                      {askRefusalText(mode.code, mode.amount)}
                      {mode.note ? <span className="mt-2 block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{mode.note}</span> : null}
                    </R2Notice>
                    {mode.code === "unauthorized" && !me ? <div className="mt-4"><LoginButton /></div> : null}
                    <div className="mt-6 grid gap-2">
                      {mode.back ? <R2Button onClick={() => setMode(mode.back!.choices ?? { ...mode.back!, busy: false })}>{mode.back.choices ? "Compare agents" : "Back"} <Arrow /></R2Button> : null}
                      <R2Button variant={mode.back ? "text" : "primary"} onClick={reset}>Describe something else</R2Button>
                    </div>
                  </div>
                ) : null}
              </div>
              {hasPanel ? (
                <div className={listed ? "min-w-0 lg:sticky lg:top-6 lg:self-start" : "min-w-0 max-w-[640px]"}>
                  {mode.kind === "routed" ? (
                    <RouteCard
                      pick={mode.pick} alternatives={mode.alternatives} question={mode.prompt} missing={mode.missing} busy={mode.busy} note={mode.note}
                      direct={direct && !hasFee(mode.pick.fee)}
                      onSwap={(p) => swap(mode, p)} onQuote={(answers) => void quoteRouted(mode, answers)}
                      onCancel={() => (mode.choices ? setMode(mode.choices) : reset())}
                      cancelLabel={backLabel}
                    />
                  ) : null}
                  {mode.kind === "quote" ? (
                    <QuoteCard
                      quote={mode.quote} nowMs={now} paying={false} direct={direct} available={(onMainnet ? mainnetWallet : wallet)?.balance ?? null}
                      onPay={() => void pay(mode.quote, mode.question)} onCancel={reset}
                      onRefresh={mode.back ? () => void quoteRouted(mode.back!) : undefined}
                    />
                  ) : null}
                  {mode.kind === "refused" && mode.code === "terms_required" ? <TermsPanel onAccepted={() => retry(mode)} onCancel={reset} /> : null}
                  {shortOf ? <TopUpPanel wallet={shortWallet} price={shortOf} onFunded={shortMainnet ? refreshMainnet : refreshWallet} onCancel={reset} /> : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {mode.kind === "run" ? (
          <div className="mt-10">
            {/* R2 keys "pending" (41:2115) and "result" (41:2169). */}
            <h1 className="break-words text-balance text-[32px] font-bold leading-[36px] tracking-[-0.01em] text-ink">{runTitle(shown?.phase)}</h1>
            <p className="mt-2 break-words text-[16px] leading-[22px] text-[color:var(--r2-muted)]">
              {[shown?.receipt?.label, heading.title ?? question].filter(Boolean).join("  ·  ") || "Your hire"}
            </p>
            {heading.lines && shown?.phase !== "answered" ? (
              <ul className="mt-3 space-y-1 break-all text-[13px] leading-6 text-[color:var(--r2-muted)]">
                {heading.lines.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            ) : null}
            {showConfirmError(mode.confirmError, shown?.phase) ? (
              <div className="mt-6"><R2Notice tone="error" role="alert" title="Payment not sent">{confirmFailureText(mode.confirmError!)}</R2Notice></div>
            ) : null}
            <div className="mt-6">
              {shown ? <RunView live={shown} /> : <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">{liveError ? "Agon could not load this job." : "Loading the job."}</p>}
            </div>
            {live && live.phase === "answered" && !live.preview ? <RatePanel jobId={live.jobId} agent={live.receipt?.label ?? null} /> : null}
            {live ? (
              <div className="mx-auto mt-6 max-w-[640px]">
                <R2Row href={`/r/${live.jobId}`} icon={<ReceiptIcon />} tone="ok" title="View receipt" detail={receiptRowText(live.receipt, unitFor(live.network))} />
                {live.phase === "answered" && !live.preview ? <R2Row href="#rate" icon={<PenIcon />} tone="action" title="Rate this answer" detail="Share how useful it was" /> : null}
                {!isTerminal(live.phase) ? <p className="mt-4 text-[15px] leading-[22px] text-ink">You can leave this page. Open My work to check again.</p> : null}
                <div className="mt-6 grid gap-2">
                  <R2Button onClick={reset} disabled={mode.paying}>Ask something else <Arrow /></R2Button>
                  <R2Button variant="text" href="/work">Go to My work</R2Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {canAct && history.length > 0 && start ? (
          <section aria-labelledby="history-heading" className="mt-14">
            <div className="flex items-baseline justify-between gap-4 border-b border-[color:var(--hairline-strong)] pb-3">
              <h2 id="history-heading" className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">Your recent hires</h2>
              <a href="/work" className="inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.14em] text-ink-2 hover:text-accent">My work →</a>
            </div>
            <ul className="divide-y divide-[color:var(--hairline)]">
              {history.map((h) => (
                <li key={h.jobId}>
                  <a href={`/r/${h.jobId}`} className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 py-4 hover:text-accent">
                    <span className="min-w-0 break-words text-sm text-ink">{hireLabel(h)}</span>
                    <span className="flex items-center gap-4 justify-self-end">
                      <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                        <span aria-hidden className={`inline-block size-2 ${STATE_DOT[h.state] ?? "border border-[color:var(--ink-3)]"}`} />
                        {hireStateText(h.state)}
                      </span>
                      <span className="font-mono text-[13px] tabular-nums text-ink">{h.price} USDC</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <Pager page={historyPage} hasMore={historyMore} onPage={setHistoryPage} label="Recent hire pages" />
          </section>
        ) : null}
      </div>
    </StageShell>
  );
}

/// The run screen's title follows the job, not the request.
function runTitle(phase: string | undefined): string {
  if (phase === "answered") return "Your answer";
  if (phase === "paying" || phase === "quoted") return "Checking payment";
  if (phase === "working") return "Working on it";
  if (phase === "refunded") return "Refunded";
  if (phase === "failed") return "Not delivered";
  return "Your hire";
}

/// The status word over a refusal; the sentence under it says what happened.
function refusalTitle(code: string): string {
  if (code === "unauthorized") return "Sign in to continue";
  if (code === "no_match") return "No agent for this yet";
  if (code === "over_your_max" || code === "over_per_payment" || code === "over_daily") return "Payment declined";
  return "Nothing was charged";
}

function ReceiptIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></svg>;
}
function PenIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m4 20 4-1 11-11-3-3L5 16zM14 6l3 3" /></svg>;
}

const STATE_DOT: Record<string, string> = { delivered: "bg-[color:var(--ok)]", refunded: "bg-[color:var(--warn)]", failed: "bg-[color:var(--err)]" };
