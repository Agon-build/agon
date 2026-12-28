"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AgentStart } from "@/components/stage/AgentStart";
import { CategorySelect } from "@/components/stage/CategorySelect";
import { LiveMarkets } from "@/components/stage/LiveMarkets";
import { ChoiceList } from "@/components/stage/ChoiceList";
import { Composer } from "@/components/stage/Composer";
import { RatePanel } from "@/components/stage/RatePanel";
import { Pager } from "@/components/redesign/Pager";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { SoonServices } from "@/components/r2/SoonServices";
import { Arrow, Chevron, R2Button, R2Inline, R2Notice, R2Row, R2Section } from "@/components/r2/ui";
import { QuoteCard } from "@/components/stage/QuoteCard";
import { RouteCard } from "@/components/stage/RouteCard";
import { RunView } from "@/components/stage/RunView";
import { StageShell } from "@/components/stage/StageShell";
import { TermsPanel } from "@/components/stage/TermsPanel";
import { TopUpPanel } from "@/components/stage/TopUpPanel";
import { TaskBrief } from "@/components/stage/TaskBrief";
import { briefFor, dayOf, homeShortcuts, homeTasks, type HomeExample } from "@/lib/agon/home-r2";
import { getShelf } from "@/lib/agon/shop-api";
import { getOffer } from "@/lib/agon/model-api";
import type { ShopShelfService } from "@/lib/agon/shop-shelf";
import { ArenaCard, HomeChoices, HomeShortcuts, TryTasks } from "@/components/r2/HomeChoices";
import { useLiveJob } from "@/components/stage/useLiveJob";
import { useNow } from "@/components/stage/useNow";
import { LoginButton } from "@/components/pengu/LoginButton";
import { useAuth } from "@/hooks/useAuth";
import { useMoney } from "@/hooks/useMoney";
import { confirmHire, getCategories, getExamples, getHistory, getStageConfig, getWallet, quoteRoute, routeDirect, routeRequest, StageApiError } from "@/lib/agon/stage";
import { AgonApiError, getListing, inspectManifest } from "@/lib/agon/client";
import { hireStart, type HireStart } from "@/lib/agon/hire-start";
import { canAfford, DEFAULT_MAX, overLimit } from "@/lib/agon/hire-panel";
import { hasFee, mainnetInView, mergeAnswers, sourcesNote } from "@/lib/agon/route-view";
import { clarifyFor, moneyOfChoices, unitFor } from "@/lib/agon/explore-r2";
import { askRefusalText, refusalNote, CHOICES_COPY, confirmFailureText, hireHeading, showConfirmError } from "@/lib/agon/stage-copy";
import type { AskResponse, ChoiceGroups, HireCategory, HireCategoryId, HistoryItem, RoutePick, RouteSourceStatus, StageConfig, StageWallet } from "@/lib/agon/stage-types";
import { receiptRowText } from "@/lib/agon/receipt-r2";
import { currentHires, hireItem } from "@/lib/agon/my-work";
import { hireLabel, isTerminal } from "@/lib/agon/stage-view";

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
  | { kind: "refused"; question: string; typed?: string | null; category?: HireCategoryId; code: string; amount?: string; network?: "arc-testnet" | "arc"; back?: Routed; note?: string | null }
  | { kind: "run"; jobId: string; question: string | null; paying: boolean; confirmError: string | null; mainnet: boolean };

/// Recent hires shown at a time on Home.
const RECENT = 5;

export function HireClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { me, refresh } = useAuth();
  const now = useNow();
  const { show } = useMoney();
  const resumeJob = params?.get("job") ?? null;
  // An agent the person chose on its page: their task goes to it, with no routing fee.
  const agentRef = params?.get("agent") ?? null;
  const [agent, setAgent] = useState<HireStart>({ state: "loading" });
  const [agentTry, setAgentTry] = useState(0);
  // The task stays in the box when the person steps back from the price.
  const [draft, setDraft] = useState("");
  // The most one hire may cost. An agent picked on its page shows its price first, so no limit applies there.
  const [limit, setLimit] = useState<string>(DEFAULT_MAX);
  const max = agentRef ? "" : limit;
  const stageQuery = params?.get("stage") === "1" ? "&stage=1" : "";
  const [config, setConfig] = useState<StageConfig | null>(null);
  const [wallet, setWallet] = useState<StageWallet | null>(null);
  const [mainnetWallet, setMainnetWallet] = useState<StageWallet | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [categories, setCategories] = useState<HireCategory[]>([]);
  useEffect(() => { getCategories().then(setCategories).catch(() => setCategories([])); }, []);
  // Home offers a shop service only while it takes orders.
  const [services, setServices] = useState<ShopShelfService[]>([]);
  useEffect(() => { getShelf(null).then((s) => setServices(s.services)).catch(() => setServices([])); }, []);
  // AI model replies can be off; nothing on Home points at them until the backend says they are open.
  const [models, setModels] = useState(false);
  useEffect(() => { getOffer().then((o) => setModels(o.available)).catch(() => setModels(false)); }, []);
  // Null until the examples load, so the page does not change shape twice.
  const [examples, setExamples] = useState<HomeExample[] | null>(null);
  useEffect(() => { getExamples().then(setExamples); }, []);
  const tasks = homeTasks(services, examples ?? []);
  // An example goes into the request box, ready to edit; nothing is sent.
  const [filled, setFilled] = useState(0);
  const fill = (text: string) => { setDraft(text); setFilled((n) => n + 1); };
  useEffect(() => {
    if (!filled) return;
    const box = document.getElementById("ask-question");
    box?.focus({ preventScroll: true });
    box?.scrollIntoView({ block: "center" });
  }, [filled]);
  // A task with its own request screen; what the person wrote there is kept when they step back to it.
  const taskKey = agentRef || resumeJob ? null : params?.get("task") ?? null;
  const brief = briefFor(taskKey);
  const [briefDraft, setBriefDraft] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(resumeJob ? { kind: "run", jobId: resumeJob, question: null, paying: false, confirmError: null, mainnet: false } : { kind: "idle" });
  // The page follows the address: a job link opens that job, and HIRE in the nav (no job)
  // leaves a finished job for a fresh start. A payment in flight is never left this way.
  useEffect(() => {
    setMode((m) => {
      if (resumeJob) return m.kind === "run" && m.jobId === resumeJob ? m : { kind: "run", jobId: resumeJob, question: null, paying: false, confirmError: null, mainnet: false };
      return m.kind === "run" && !m.paying ? { kind: "idle" } : m;
    });
  }, [resumeJob]);
  // The browser's Back between Home and a task screen closes whatever the last request opened.
  useEffect(() => { setMode((m) => (m.kind === "run" ? m : { kind: "idle" })); }, [taskKey]);
  const { live, error: liveError } = useLiveJob(mode.kind === "run" ? mode.jobId : null, { active: mode.kind === "run" && mode.paying });

  const canAct = Boolean(me) || Boolean(config?.preview);
  const refreshWallet = useCallback(() => {
    if (!canAct) return;
    getWallet().then(setWallet).catch(() => setWallet(null));
    // Read in one go, so prices nobody paid can be left out without leaving short pages.
    getHistory(1, 50).then((h) => setHistory(currentHires(h.items, Date.now()))).catch(() => setHistory([]));
  }, [canAct]);

  useEffect(() => {
    getStageConfig().then(setConfig).catch(() => setConfig(null));
  }, []);
  useEffect(() => { refreshWallet(); }, [refreshWallet]);
  useEffect(() => {
    setAgent({ state: "loading" });
    if (!agentRef) return;
    let live = true;
    // The catalog may return the listing without its service file; read the file for the name, as the agent page does.
    getListing(agentRef)
      .then(async (l) => {
        if (l.manifest.body !== undefined) return hireStart(l, l.manifest.body);
        const read = await inspectManifest(l.manifest.uri).catch(() => null);
        return hireStart(l, read?.validation.ok ? read.body : undefined);
      })
      .then((view) => { if (live) setAgent(view); })
      .catch((e) => { if (live) setAgent({ state: e instanceof AgonApiError && e.status === 404 ? "missing" : "failed" }); });
    return () => { live = false; };
  }, [agentRef, agentTry]);

  const refreshMainnet = useCallback(() => { getWallet("arc").then(setMainnetWallet).catch(() => {}); }, []);

  // Agon reads the request and picks: forecasts go to the Lead, anything else to the best fit across Agon and Circle.
  async function ask(question: string, category?: HireCategoryId, typed: string | null = question, cap: string = max) {
    setDraft(typed ?? "");
    window.scrollTo({ top: 0 });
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
        setMode({ kind: "refused", question, typed, category, code: "no_match", note: sourcesNote(routed.sources) });
      } else if (routed.kind === "lead") {
        const quote = routed as AskResponse;
        if (quote.ok && overLimit(quote.total ?? quote.amount, cap)) setMode({ kind: "refused", question, typed, category, code: "over_your_max", amount: quote.total ?? quote.amount });
        else if (quote.ok) setMode({ kind: "quote", question, quote });
        else setMode({ kind: "refused", question, typed, category, code: quote.code ?? "network_unavailable", amount: quote.amount });
      } else {
        setMode({ kind: "refused", question, typed, category, code: routed.code, note: refusalNote(routed.area) });
      }
      refreshWallet();
    } catch (e) {
      const code = e instanceof StageApiError ? e.code : "network_unavailable";
      // A lapsed session: show the page signed out so the sign-in button appears.
      if (code === "unauthorized") void refresh();
      setMode({ kind: "refused", question, typed, category, code });
    }
  }

  // The exact price for the chosen service, with the person's answer laid over the filled input.
  async function quoteRouted(prev: Routed, add?: Record<string, string>, cap: string = max) {
    // Every answer given so far goes with each quote, so a second question never undoes the first.
    const r = { ...prev, answers: mergeAnswers(prev.answers, add), busy: false };
    setMode({ ...r, busy: true });
    try {
      const quote = await quoteRoute(r.routeId, r.pick.reference, Object.keys(r.answers).length > 0 ? r.answers : undefined);
      if (quote.ok && overLimit(quote.total ?? quote.amount, cap)) setMode({ kind: "refused", question: r.question, code: "over_your_max", amount: quote.total ?? quote.amount, back: r });
      else if (quote.ok) setMode({ kind: "quote", question: r.question, quote, back: r });
      else if (quote.code === "missing_input") setMode({ ...r, missing: quote.missing ?? [], prompt: quote.question ?? null });
      // A refusal one detail fixes (Quote compare's currency or quantity) asks for it here; nothing was charged.
      else if (quote.code && clarifyFor(quote.code)) setMode({ ...r, missing: [clarifyFor(quote.code)!.field], prompt: clarifyFor(quote.code)!.question });
      else setMode({ kind: "refused", question: r.question, code: quote.code, amount: quote.amount, network: quote.network, back: r });
    } catch (e) {
      const code = e instanceof StageApiError ? e.code : "network_unavailable";
      if (code === "unauthorized") void refresh();
      setMode({ kind: "refused", question: r.question, code, back: r });
    }
    refreshWallet();
    if (r.pick.network === "arc") refreshMainnet();
  }

  // Browse a category with nothing typed, or move a typed request to another category.
  function browse(category: HireCategoryId, typed: string | null = null) {
    const label = categories.find((c) => c.id === category)?.label ?? "Agents";
    void ask(typed ?? label, category, typed);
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

  function retry(m: Extract<Mode, { kind: "refused" }>, cap: string = max) {
    if (m.back) void quoteRouted(m.back, undefined, cap);
    else void ask(m.question, m.category, m.typed, cap);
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
    setDraft("");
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

  /// Back to the first screen. The request stays in the box unless the person asked for a new one.
  function reset() {
    setMode({ kind: "idle" });
    router.replace(agentRef ? `/?agent=${encodeURIComponent(agentRef)}` : brief && taskKey ? `/?task=${encodeURIComponent(taskKey)}${stageQuery}` : `/${stageQuery ? "?stage=1" : ""}`, { scroll: false });
  }

  /// Home with an empty box, or the chosen agent's start screen.
  function startOver() {
    setDraft("");
    setBriefDraft(null);
    reset();
    if (brief) router.replace(`/${stageQuery ? "?stage=1" : ""}`, { scroll: false });
  }

  // While the payment is in flight the job can still read "quoted"; show it as paying, not as unpaid.
  const shown = live && mode.kind === "run" && mode.paying && live.phase === "quoted" ? { ...live, phase: "paying" as const } : live;
  const question = mode.kind === "idle" ? null : mode.kind === "run" ? (mode.question ?? live?.question ?? null) : mode.question;
  const heading = hireHeading(question, live?.receipt?.label ?? (agent.state === "ready" ? agent.name : null));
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
  // With no example and no recent work, the Arena card has the row to itself.
  const alone = examples !== null && tasks.length === 0 && !(canAct && history.length > 0);
  const hasPanel = mode.kind === "routed" || mode.kind === "quote" || (mode.kind === "refused" && (mode.code === "terms_required" || Boolean(shortOf)));

  // Each step of a hire comes into view below the 64px header and takes focus, wherever the last one left the page.
  const panel = useRef<HTMLDivElement>(null);
  const step = mode.kind === "routed" ? `routed ${mode.pick.reference} ${mode.missing[0] ?? ""}`
    : mode.kind === "quote" ? `quote ${mode.quote.jobId}`
    : mode.kind === "refused" ? `refused ${mode.code}`
    : mode.kind === "run" && mode.paying ? "run" : null;
  useEffect(() => {
    if (!step) return;
    const card = panel.current;
    if (!card) { window.scrollTo({ top: 0 }); return; }
    const top = card.getBoundingClientRect().top;
    if (top < 64 || top > window.innerHeight * 0.4) card.scrollIntoView({ block: "start" });
    (card.querySelector<HTMLElement>("#route-answer") ?? card).focus({ preventScroll: true });
  }, [step]);

  if (start && agentRef) {
    return (
      <StageShell network={config?.network ?? null} preview={config?.preview}>
        <AgentStart
          key={agentRef} agent={agent} reference={agentRef} signedIn={canAct} busy={mode.kind === "quoting"} draft={draft}
          onSubmit={(task) => void ask(task)} onRetry={() => setAgentTry((n) => n + 1)}
        />
      </StageShell>
    );
  }

  if (start && brief) {
    return (
      <StageShell network={config?.network ?? null} preview={config?.preview}>
        <TaskBrief
          key={taskKey} brief={brief} draft={briefDraft ?? brief.example} signedIn={canAct} busy={mode.kind === "quoting"}
          onSubmit={(task) => { setBriefDraft(task); void ask(task); }}
        />
      </StageShell>
    );
  }

  return (
    <StageShell network={config?.network ?? null} preview={config?.preview}>
      <div className="mx-auto max-w-[1280px] px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
        {/* R2 top bar (frames pay 41:2015, pending 41:2115, result 41:2169): Back, and which money this is. */}
        {!start ? (
          <div className="flex min-h-11 items-center justify-between gap-3">
            <button type="button" onClick={goBack} disabled={backLocked} aria-label="Back" className="disabled:cursor-not-allowed disabled:text-[color:var(--r2-on-action-disabled)] -ml-2 grid size-11 place-items-center rounded-[12px] text-ink hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
              <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19 12H6M11.5 6 5.5 12l6 6" /></svg>
            </button>
            <span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{mode.kind === "choices" ? moneyOfChoices(mode.groups) : onMainnet ? "Real money" : "Test money"}</span>
          </div>
        ) : null}

        {start ? (
          // R2 Home (frames home 41:1093 / 38:89, home768 41:5394 / 38:4128, home1440 41:1243 / 38:3631).
          <div className="mx-auto mt-6 max-w-[1000px] sm:mt-10">
            <h1 className="text-[39px] font-bold leading-[42px] tracking-[-0.02em] text-ink lg:text-[53px] lg:leading-[58px]">{models ? "Find an agent or use a model" : "Find an agent for the job"}</h1>
            <div className="mt-6">
              <Composer key={filled} disabled={mode.kind === "quoting"} signedIn={canAct} draft={draft} limit={limit} onLimit={setLimit} onSubmit={(q) => void ask(q)} />
            </div>
            {mode.kind === "quoting" ? <p role="status" className="mt-4 text-sm text-ink-2">{CHOICES_COPY.loading}</p> : null}
            <HomeChoices models={models} />
            <HomeShortcuts items={homeShortcuts(categories, services, models)} disabled={mode.kind === "quoting" || !canAct} onPick={(id) => browse(id)} />
            <div className={`mt-6 grid grid-cols-[minmax(0,1fr)] md:mt-4 md:items-start ${alone ? "" : "md:grid-cols-[minmax(0,1fr)_310px] md:gap-x-7 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-16"}`}>
              <div className="md:order-2 md:mt-8"><ArenaCard wide={alone} /></div>
              <div className="min-w-0">
                {tasks.length > 0 ? <div className={canAct && history.length > 0 ? "md:hidden" : undefined}><TryTasks tasks={tasks} disabled={mode.kind === "quoting"} onFill={fill} /></div> : null}
                {canAct && history.length > 0 ? (
                  <R2Section id="history-heading" title="Recent work" action={<R2Inline href="/work">View all</R2Inline>}>
                    <ul>
                      {history.slice((historyPage - 1) * RECENT, historyPage * RECENT).map((h) => {
                        const item = hireItem(h);
                        return (
                          <li key={h.jobId}>
                            <R2Row href={item.href} icon={<ExploreIcon name="sparkle" />} tone={item.tone} title={hireLabel(h)} detail={[item.status, dayOf(h.createdAt)].filter(Boolean).join(" · ")}
                              trailing={<span className="flex items-center gap-2"><span className="r2-num whitespace-nowrap text-[15px] font-medium text-ink">{show(h.price)}</span><Chevron /></span>} />
                          </li>
                        );
                      })}
                    </ul>
                    <Pager page={historyPage} hasMore={history.length > historyPage * RECENT} onPage={setHistoryPage} label="Recent hire pages" />
                  </R2Section>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
        {start ? (
          <div className="mx-auto max-w-[1000px]">
            <CategorySelect categories={categories} disabled={mode.kind === "quoting" || !canAct} onPick={(id) => browse(id)} />
            {categories.some((c) => c.id === "prediction") ? <LiveMarkets disabled={mode.kind === "quoting" || !canAct} onPick={(request) => void ask(request, "prediction")} /> : null}
          </div>
        ) : null}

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
                {mode.kind === "choices" || (mode.kind === "refused" && mode.code === "no_match") ? <SoonServices text={mode.question} how="request" /> : null}
                {listed ? (
                  <ChoiceList
                    category={listed.category} categories={categories} groups={listed.groups} sources={listed.sources} busy={listed.busy || (mode.kind === "routed" && mode.busy)} selected={selected} limit={limit} onLimit={setLimit}
                    onChoose={(p) => choose(listed, p)} onCategory={(id) => browse(id, listed.typed)} onCancel={reset}
                  />
                ) : null}
                {mode.kind === "refused" && !shortOf && mode.code !== "terms_required" ? (
                  // R2 key "notpaid" (frame 41:5989): what stopped, in one sentence, then the way on.
                  <div className="stage-print">
                    <R2Notice tone="attention" role="alert" title={refusalTitle(mode.code)}>
                      {askRefusalText(mode.code, mode.amount && show(mode.amount))}
                      {mode.note ? <span className="mt-2 block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{mode.note}</span> : null}
                    </R2Notice>
                    {mode.code === "not_allowed" ? <div className="mt-2"><R2Inline href="/acceptable-use">See what Agon does not take</R2Inline></div> : null}
                    {mode.code === "unauthorized" && !me ? <div className="mt-4"><LoginButton /></div> : null}
                    <div className="mt-6 grid gap-2">
                      {mode.back ? <R2Button onClick={() => setMode(mode.back!.choices ?? { ...mode.back!, busy: false })}>{mode.back.choices ? "Compare agents" : "Back"} <Arrow /></R2Button> : null}
                      {mode.code === "over_your_max" ? <R2Button variant={mode.back ? "text" : "primary"} onClick={() => { setLimit(""); retry(mode, ""); }}>Remove my limit and show the price</R2Button> : null}
                      <R2Button variant={mode.back || mode.code === "over_your_max" ? "text" : "primary"} onClick={startOver}>Describe something else</R2Button>
                    </div>
                  </div>
                ) : null}
              </div>
              {hasPanel ? (
                <div ref={panel} tabIndex={-1} className={listed ? "min-w-0 scroll-mt-[88px] focus:outline-none lg:sticky lg:top-[88px] lg:self-start" : "min-w-0 max-w-[640px] scroll-mt-[88px] focus:outline-none"}>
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
                <R2Row href={`/r/${live.jobId}`} icon={<ReceiptIcon />} tone="ok" title="View receipt" detail={receiptRowText(live.receipt, unitFor(live.network), show)} />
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
  if (code === "not_allowed") return "Request not taken";
  if (code === "over_your_max") return "Over your limit";
  if (code === "over_per_payment" || code === "over_daily") return "Payment declined";
  return "Nothing was charged";
}

function ReceiptIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></svg>;
}
function PenIcon() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m4 20 4-1 11-11-3-3L5 16zM14 6l3 3" /></svg>;
}
