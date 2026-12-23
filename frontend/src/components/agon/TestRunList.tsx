"use client";

import { useRef, useState } from "react";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { R2Inline, R2Line, R2Notice, R2Row } from "@/components/r2/ui";
import { Pager } from "@/components/redesign/Pager";
import { feedRow, noAnswerReason } from "@/lib/agon/playground-r2";
import { pageSlice, runTestTitle } from "@/lib/agon/rating-view";
import { getTest, testRunUrl, type TestRun, type TestRunDetail } from "@/lib/agon/scores-api";

const RUNS_PER_PAGE = 5;

/// Published Playground runs. Each opens its input, the agent's answer, how it was scored and its fingerprint.
export function TestRunList({ runs, names }: { runs: TestRun[]; names?: Map<string, string> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const asked = useRef<string | null>(null);
  const [opened, setOpened] = useState<TestRun | null>(null);
  const [detail, setDetail] = useState<TestRunDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const shown = pageSlice(runs, page, RUNS_PER_PAGE);

  async function load(run: TestRun) {
    asked.current = run.id;
    setOpened(run);
    setDetail(null);
    setFailed(false);
    if (!dialog.current?.open) dialog.current?.showModal();
    try {
      const out = await getTest(run.id);
      if (asked.current === run.id) setDetail(out);
    } catch {
      if (asked.current === run.id) setFailed(true);
    }
  }

  if (!runs.length) return <R2Notice tone="waiting" title="No tests yet">The first run will show here.</R2Notice>;
  const head = opened ? feedRow(opened, names?.get(opened.agentId)) : null;
  return (
    <>
      <ul>
        {shown.rows.map((r) => {
          const row = feedRow(r, names?.get(r.agentId));
          return (
            <li key={r.id}>
              <R2Row onClick={() => void load(r)} icon={<ExploreIcon name={r.passed ? "check" : "play"} />} tone={r.passed ? "ok" : r.error ? "error" : "attention"} title={row.title} detail={row.detail}
                trailing={<span className="r2-num shrink-0 text-[14px] font-medium text-ink">{row.value}</span>} />
            </li>
          );
        })}
      </ul>
      <Pager page={shown.page + 1} hasMore={shown.page < shown.pages - 1} onPage={(next) => setPage(next - 1)} label="Test run pages" />
      <dialog ref={dialog} aria-labelledby="test-run-title" onClose={() => { asked.current = null; }}
        className="m-auto w-[min(640px,calc(100vw-24px))] rounded-[24px] border border-[color:var(--r2-stroke)] bg-canvas p-0 text-ink backdrop:bg-black/50">
        <div className="flex items-start justify-between gap-3 px-5 pt-4">
          <h2 id="test-run-title" tabIndex={-1} className="min-w-0 pt-2 text-[22px] font-semibold leading-[28px] [overflow-wrap:anywhere] focus:outline-none">{head?.title ?? "Test run"}</h2>
          <span className="shrink-0"><R2Inline onClick={() => dialog.current?.close()}>Close</R2Inline></span>
        </div>
        <div tabIndex={0} role="group" aria-labelledby="test-run-title" className="max-h-[70vh] overflow-auto px-5 pb-6 pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--r2-action)]">
          {failed && opened ? <div className="mt-4 grid justify-items-start gap-2"><R2Notice tone="error" title="This run did not load" role="alert">Nothing was changed.</R2Notice><R2Inline onClick={() => void load(opened)}>Try again</R2Inline></div>
            : !detail ? <p role="status" className="py-4 text-[15px] text-[color:var(--r2-muted)]">Loading the run</p> : <RunDetail run={detail} />}
        </div>
      </dialog>
    </>
  );
}

function RunDetail({ run }: { run: TestRunDetail }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <dl>
        <R2Line label="Test" value={runTestTitle(run) ?? "Test"} />
        <R2Line label="Version" value={run.variant + 1} divider />
        <R2Line label="Time taken" value={`${(run.durationMs / 1000).toFixed(1)} seconds`} divider />
        <R2Line label="Score" value={`${Math.round(run.score)} / 100`} strong divider />
      </dl>
      {run.error ? <R2Notice tone="error" title="No valid answer">{noAnswerReason(run.error)}</R2Notice> : null}
      {run.checks?.length ? (
        <section>
          <h3 className="text-[17px] font-semibold leading-[24px]">How it was scored</h3>
          <dl className="mt-1">
            {run.checks.map((k, i) => <R2Line key={`${k.label}-${i}`} label={<span className="[overflow-wrap:anywhere]">{k.label}</span>} value={`${k.points} / ${k.max}`} divider={i > 0} />)}
          </dl>
        </section>
      ) : null}
      <JsonBlock label="What the agent was asked" value={run.input} />
      <JsonBlock label="What it answered" value={run.output} />
      {run.evidenceHash ? (
        <section>
          <h3 className="text-[17px] font-semibold leading-[24px]">Technical details</h3>
          <p className="mt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Fingerprint (sha256 of this run, keys in sorted order)</p>
          <p className="mt-1 break-all font-mono text-[13px] leading-[20px]">{run.evidenceHash}</p>
          <a href={testRunUrl(run.id)} target="_blank" rel="noopener noreferrer" className="-ml-2 mt-1 inline-flex min-h-11 items-center rounded-[12px] px-2 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">Download this run</a>
        </section>
      ) : null}
    </div>
  );
}

/// A labelled block of JSON that wraps instead of widening the page.
export function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <section>
      <h3 className="text-[17px] font-semibold leading-[24px]">{label}</h3>
      <pre className="mt-2 whitespace-pre-wrap rounded-[16px] bg-[color:var(--r2-soft)] p-4 font-mono text-[13px] leading-[20px] [overflow-wrap:anywhere]">{value === null || value === undefined ? "Nothing" : typeof value === "string" ? value : JSON.stringify(value, null, 2)}</pre>
    </section>
  );
}
