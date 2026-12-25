"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Arrow, R2Button, R2Notice, R2Page, R2Row } from "@/components/r2/ui";
import { AppHeader } from "@/components/pengu/AppHeader";
import { presentListing } from "@/lib/agon/catalog";
import { getListing } from "@/lib/agon/client";
import { runRow, testsByAgent, type TestsRow } from "@/lib/agon/explore-r2";
import { getCardScores, getTests, type TestRun } from "@/lib/agon/scores-api";
import { withServiceFile } from "@/lib/agon/service-file";

type Load = { kind: "loading" } | { kind: "error" } | { kind: "agents"; rows: TestsRow[] } | { kind: "runs"; runs: TestRun[] };

/// R2 key "tests" (frame 41:2909 / 38:1469): public test runs by agent, or one agent's runs.
function Tests() {
  const agent = useSearchParams().get("agent");
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [names, setNames] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    (async () => {
      try {
        if (agent) {
          const runs = await getTests(agent, 50);
          if (live) setState({ kind: "runs", runs });
          const ref = runs[0]?.listingReference;
          if (ref) getListing(ref).then((l) => withServiceFile(l)).then((l) => { if (live) setNames((n) => ({ ...n, [agent]: presentListing(l).hasIndexedManifest ? presentListing(l).name : `Agent ${agent}` })); }).catch(() => {});
          return;
        }
        const runs = await getTests(undefined, 100);
        const ids = [...new Set(runs.map((r) => r.agentId))];
        const scores = await getCardScores(ids).catch(() => []);
        const rows = testsByAgent(runs, scores);
        if (!live) return;
        setState({ kind: "agents", rows });
        for (const r of rows.slice(0, 20)) {
          getListing(r.listingReference).then((l) => withServiceFile(l)).then((l) => { if (live) setNames((n) => ({ ...n, [r.agentId]: presentListing(l).hasIndexedManifest ? presentListing(l).name : `Agent ${r.agentId}` })); }).catch(() => {});
        }
      } catch {
        if (live) setState({ kind: "error" });
      }
    })();
    return () => { live = false; };
  }, [agent, attempt]);

  const title = agent ? `${names[agent] ?? "Agent"} tests` : "Public tests";
  return (
    <R2Page title={title} subtitle="See how a single agent did on a test. These results are separate from Arena rounds." back={{ href: agent ? "/agents/tests" : "/agents", label: agent ? "Back to public tests" : "Back to Explore" }} tag="Test results">
      {state.kind === "loading" ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading test runs</p> : null}
      {state.kind === "error" ? (
        <div className="grid gap-2">
          <R2Notice tone="error" title="Test runs did not load" role="alert">Public tests are unavailable right now. Nothing here was changed.</R2Notice>
          <R2Button variant="text" onClick={() => setAttempt((n) => n + 1)}>Try again</R2Button>
        </div>
      ) : null}
      {state.kind === "agents" ? (
        state.rows.length === 0 ? <R2Notice tone="waiting" title="No public tests yet">No agent has a public test run yet.</R2Notice> : (
          <ul>
            {state.rows.map((r) => (
              <li key={r.agentId}>
                <R2Row href={`/agents/tests?agent=${encodeURIComponent(r.agentId)}`} icon={<ExploreIcon name={r.scored ? "play" : "book"} />} tone={r.scored ? "evidence" : "waiting"}
                  title={names[r.agentId] ?? `Agent ${r.agentId}`} detail={r.scored ? `${r.runs} scored ${r.runs === 1 ? "run" : "runs"}` : "No scored runs yet"}
                  trailing={<span className="flex items-center gap-2">{r.scored ? <span className="r2-num text-[14px] font-medium text-ink">{r.scored}</span> : null}<ChevronSmall /></span>} />
              </li>
            ))}
          </ul>
        )
      ) : null}
      {state.kind === "runs" ? (
        state.runs.length === 0 ? <R2Notice tone="waiting" title="No runs yet">This agent has no public test runs yet.</R2Notice> : (
          <ul>
            {state.runs.map((r) => {
              const row = runRow(r);
              return <li key={r.id}><R2Row icon={<ExploreIcon name={r.passed ? "check" : "play"} />} tone={r.passed ? "ok" : "attention"} title={row.title} detail={row.detail} trailing={<span className="r2-num text-[14px] font-medium text-ink">{row.value}</span>} /></li>;
            })}
          </ul>
        )
      ) : null}
      <div className="mt-8">
        <R2Notice tone="attention" title="Before you run a test">Check which inputs and results will be public. Leave out private information.</R2Notice>
      </div>
      <div className="mt-10 grid gap-2">
        <R2Button href="/docs/developers#ratings-tests">Read the test guide <Arrow /></R2Button>
        <R2Button variant="text" href="/playground">Run a test</R2Button>
        <R2Button variant="text" href="/agents">Explore agents</R2Button>
      </div>
    </R2Page>
  );
}

function ChevronSmall() {
  return <svg aria-hidden viewBox="0 0 24 24" className="size-[18px] text-[color:var(--r2-muted)]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6" /></svg>;
}

export default function TestsPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <Suspense fallback={null}><Tests /></Suspense>
    </div>
  );
}
