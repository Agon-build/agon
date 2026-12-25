"use client";

import { useEffect, useMemo, useState } from "react";

import { SelectField } from "@/components/agon/list/ListFields";
import { TestRunList } from "@/components/agon/TestRunList";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Arrow, R2Button, R2Notice, R2Row, R2Section } from "@/components/r2/ui";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { presentListing } from "@/lib/agon/catalog";
import { getListing, listListings } from "@/lib/agon/client";
import { remainingLine, testResult } from "@/lib/agon/playground-r2";
import { categoryLabel, runErrorText, testInfo } from "@/lib/agon/rating-view";
import { getRemaining, getTests, runTest, type TestRun } from "@/lib/agon/scores-api";
import { withServiceFile } from "@/lib/agon/service-file";
import type { AgonListing } from "@/lib/agon/types";

type Loaded<T> = { kind: "loading" } | { kind: "failed" } | { kind: "ready"; items: T[] };
type Run = { kind: "idle" | "running" } | { kind: "done"; run: TestRun } | { kind: "error"; text: string; signIn: boolean };

const canTest = (l: AgonListing) => l.status === "Listed" && testInfo(l.category, l.manifest.body) !== null;

/// Test any listed agent in a testable category; every result is published (spec 20.3).
export function PublicTestPanel() {
  const { networkKey } = useAgonNetwork();
  const { refresh } = useAuth();
  const [agents, setAgents] = useState<Loaded<AgonListing>>({ kind: "loading" });
  const [feed, setFeed] = useState<Loaded<TestRun>>({ kind: "loading" });
  const [selected, setSelected] = useState("");
  const [untestable, setUntestable] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [state, setState] = useState<Run>({ kind: "idle" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setAgents({ kind: "loading" });
    setUntestable(false);
    (async () => {
      const page = await listListings({ limit: 100, network: networkKey });
      const items = (await Promise.all(page.items.filter((l) => l.status === "Listed").map((l) => withServiceFile(l, networkKey)))).filter(canTest);
      const requested = new URLSearchParams(window.location.search).get("listing");
      if (requested && !items.some((l) => l.id === requested)) {
        // The asked-for agent may sit past the first page. Another agent is never tested in its place.
        const asked = await getListing(requested).then((l) => withServiceFile(l, networkKey)).catch(() => null);
        if (asked && canTest(asked)) items.unshift(asked);
      }
      if (!live) return;
      const known = requested ? items.some((l) => l.id === requested) : true;
      setAgents({ kind: "ready", items });
      setUntestable(!known);
      setSelected(requested ? (known ? requested : "") : items[0]?.id ?? "");
    })().catch(() => { if (live) setAgents({ kind: "failed" }); });
    return () => { live = false; };
  }, [networkKey, attempt]);

  useEffect(() => {
    let live = true;
    setFeed({ kind: "loading" });
    getTests(undefined, 20).then((items) => { if (live) setFeed({ kind: "ready", items }); }).catch(() => { if (live) setFeed({ kind: "failed" }); });
    return () => { live = false; };
  }, [attempt]);

  const items = useMemo(() => (agents.kind === "ready" ? agents.items : []), [agents]);
  const listing = useMemo(() => items.find((l) => l.id === selected) ?? null, [items, selected]);
  const names = useMemo(() => new Map(items.map((l) => [l.agentId, presentListing(l).name])), [items]);
  useEffect(() => {
    let live = true;
    setRemaining(null);
    setState({ kind: "idle" });
    if (listing) void getRemaining(listing.agentId).then((left) => { if (live) setRemaining(left); });
    return () => { live = false; };
  }, [listing]);

  async function run() {
    if (!listing) return;
    setState({ kind: "running" });
    try {
      const out = await runTest(listing.id);
      setState({ kind: "done", run: out });
      setFeed((cur) => (cur.kind === "ready" ? { kind: "ready", items: [out, ...cur.items].slice(0, 20) } : { kind: "ready", items: [out] }));
      setRemaining(await getRemaining(listing.agentId));
    } catch (error) {
      setState({ kind: "error", text: runErrorText(error), signIn: (error as { status?: number }).status === 401 });
    }
  }

  /// Reads the session again: a lapsed one goes to sign-in and comes back here with this agent picked.
  function signIn() {
    if (listing) {
      const url = new URL(window.location.href);
      url.searchParams.set("listing", listing.id);
      window.history.replaceState(window.history.state, "", url);
    }
    void refresh();
  }

  const test = listing ? testInfo(listing.category, listing.manifest.body) : null;
  const left = remainingLine(remaining);
  const result = state.kind === "done" ? testResult(state.run) : null;
  const running = state.kind === "running";
  const retry = <R2Button variant="text" onClick={() => setAttempt((n) => n + 1)}>Try again</R2Button>;
  return (
    <>
      {agents.kind === "loading" ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading agents</p> : null}
      {agents.kind === "failed" ? <div className="grid gap-2"><R2Notice tone="error" title="Agents did not load" role="alert">No test was run.</R2Notice>{retry}</div> : null}
      {agents.kind === "ready" && items.length === 0 ? <R2Notice tone="waiting" title="Nothing to test yet">No listed agent has a public test yet.</R2Notice> : null}
      {items.length > 0 ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {untestable ? <R2Notice tone="attention" title="That agent has no public test">Choose another agent to test.</R2Notice> : null}
          <SelectField label="Agent" value={selected} disabled={running} onChange={(e) => { setSelected(e.target.value); setUntestable(false); }}>
            {selected ? null : <option value="">Choose an agent</option>}
            {items.map((l) => <option key={l.id} value={l.id}>{presentListing(l).name} · {categoryLabel(l.category)}</option>)}
          </SelectField>
          {test ? <R2Row icon={<ExploreIcon name="play" />} tone="evidence" title={test.title} detail={test.summary} /> : null}
          <R2Button onClick={() => void run()} disabled={!listing || remaining === 0} busy={running}>{running ? "Testing" : <>{state.kind === "done" ? "Run it again" : "Run the test"} <Arrow /></>}</R2Button>
          <p className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{left ? `${left} ` : ""}You can run 5 an hour.</p>
          <div aria-live="polite" className="grid gap-3 empty:hidden">
            {result ? <R2Notice tone={result.tone} title={result.title}>{result.body}</R2Notice> : null}
            {state.kind === "error" ? <R2Notice tone={state.signIn ? "attention" : "error"} title={state.signIn ? "Sign in first" : "The test did not run"}>{state.text}</R2Notice> : null}
          </div>
          {state.kind === "error" && state.signIn ? <R2Button variant="secondary" onClick={signIn}>Sign in</R2Button> : null}
        </div>
      ) : null}
      <R2Section id="recent-tests" title="Recent tests">
        {feed.kind === "loading" ? <p role="status" className="py-3 text-[15px] text-[color:var(--r2-muted)]">Loading test runs</p>
          : feed.kind === "failed" ? <div className="grid gap-2"><R2Notice tone="error" title="Test runs did not load">Public tests are unavailable right now.</R2Notice>{agents.kind === "failed" ? null : retry}</div>
          : <TestRunList runs={feed.items} names={names} />}
      </R2Section>
    </>
  );
}
