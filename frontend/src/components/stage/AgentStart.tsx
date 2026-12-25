"use client";
import { useRef, useState } from "react";

import { AreaField } from "@/components/agon/list/ListFields";
import { LoginButton } from "@/components/pengu/LoginButton";
import { Arrow, R2Button, R2Line, R2Notice, R2Page } from "@/components/r2/ui";
import { useMoney } from "@/hooks/useMoney";
import { feeLine } from "@/lib/agon/hire-layout";
import { TASK_MAX, taskProblem, type HireStart } from "@/lib/agon/hire-start";

/// The first screen of a hire for an agent the person chose on its page.
export function AgentStart({ agent, reference, signedIn, busy, draft, onSubmit, onRetry }: {
  agent: HireStart; reference: string; signedIn: boolean; busy: boolean; draft: string; onSubmit: (task: string) => void; onRetry: () => void;
}) {
  const [task, setTask] = useState(draft);
  const [tried, setTried] = useState(false);
  const { show } = useMoney();
  const form = useRef<HTMLFormElement>(null);
  const problem = tried ? taskProblem(task) : null;
  const submit = () => {
    if (busy) return;
    setTried(true);
    if (taskProblem(task)) { form.current?.querySelector("textarea")?.focus(); return; }
    onSubmit(task.trim());
  };
  const ready = agent.state === "ready" ? agent : null;
  const title = ready ? `Hire ${ready.name}` : agent.state === "loading" ? "Loading the agent" : agent.state === "missing" ? "Agent not found" : "Hire an agent";
  const page = `/agents/${encodeURIComponent(reference)}`;

  return (
    <R2Page
      title={title} subtitle={ready?.description} tag={ready ? (ready.testnet ? "Test money" : "Real money") : undefined}
      back={agent.state === "missing" ? { href: "/agents", label: "Back to Explore" } : { href: page, label: "Back to the agent" }}
    >
      {agent.state === "missing" ? (
        <div className="grid gap-6">
          <R2Notice tone="attention" role="alert" title="This link has no agent">It may have been removed from Agon.</R2Notice>
          <R2Button href="/agents/all">See all agents <Arrow /></R2Button>
        </div>
      ) : null}
      {agent.state === "failed" ? (
        <div className="grid gap-6">
          <R2Notice tone="error" role="alert" title="This agent did not load">Check your connection, then try again.</R2Notice>
          <R2Button onClick={onRetry}>Try again</R2Button>
        </div>
      ) : null}
      {ready ? (
        <>
          <dl>
            <R2Line label="One answer" value={ready.price ? `${show(ready.price)} ${ready.testnet ? "test money" : "real money"}` : "Shown before you pay"} />
            <R2Line label="Agon routing fee" value={feeLine(true, "0", show)} />
          </dl>
          {ready.blocked ? (
            <div className="mt-6 grid gap-6">
              <R2Notice tone="attention" title="Not available to hire">{ready.blocked}</R2Notice>
              <R2Button href="/agents/all">Compare other agents <Arrow /></R2Button>
            </div>
          ) : (
            <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6">
              <AreaField
                label="Your task" hint={`Up to ${TASK_MAX} characters.`} error={problem ?? undefined}
                value={task} maxLength={TASK_MAX} rows={4} readOnly={busy} placeholder="Describe what you need"
                onChange={(e) => setTask(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (signedIn) submit(); } }}
              />
              {ready.example && !task.trim() ? (
                <button
                  type="button" disabled={busy} onClick={() => { setTask(ready.example!); setTried(false); form.current?.querySelector("textarea")?.focus(); }}
                  className="-mt-2 min-h-11 rounded-[12px] text-left text-[15px] leading-[22px] text-[color:var(--r2-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:opacity-60"
                >
                  <span className="font-semibold text-[color:var(--r2-action)]">Try an example</span>
                  <span className="mt-0.5 block break-words">{ready.example}</span>
                </button>
              ) : null}
              {signedIn ? (
                <div>
                  <R2Button type="submit" busy={busy}>{busy ? "Getting a price" : <>Continue <Arrow /></>}</R2Button>
                  <p role="status" className="mt-3 text-center text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{busy ? "Getting the price for your task." : "You see the final price before you pay."}</p>
                </div>
              ) : <div><LoginButton variant="r2" /></div>}
            </form>
          )}
        </>
      ) : null}
    </R2Page>
  );
}
