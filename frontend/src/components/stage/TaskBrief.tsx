"use client";
import { useEffect, useId, useRef, useState } from "react";

import { LoginButton } from "@/components/pengu/LoginButton";
import { Arrow, R2Button, R2Inline, R2Page } from "@/components/r2/ui";
import type { Brief } from "@/lib/agon/home-r2";
import { TASK_MAX, taskProblem } from "@/lib/agon/hire-start";

/// R2 key "brief" (frame 41:1658): a task from Home with an example to edit. Nothing is sent until the person asks.
export function TaskBrief({ brief, draft, signedIn, busy, onSubmit }: {
  brief: Brief; draft: string; signedIn: boolean; busy: boolean; onSubmit: (task: string) => void;
}) {
  const [task, setTask] = useState(draft);
  const [tried, setTried] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const problem = tried ? taskProblem(task) : null;
  useEffect(() => { document.getElementById(`${id}-title`)?.focus(); }, [id]);

  const edit = () => { const el = box.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); };
  const submit = () => {
    if (busy) return;
    setTried(true);
    if (taskProblem(task)) { box.current?.focus(); return; }
    onSubmit(task.trim());
  };

  return (
    <R2Page titleId={`${id}-title`} title={brief.title} subtitle={brief.lead} tag="Test money" back={{ href: "/", label: "Back to Home" }}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (signedIn) submit(); }}>
        <div className={`rounded-[20px] border bg-[color:var(--r2-surface)] px-4 pb-2 pt-4 focus-within:ring-2 focus-within:ring-[color:var(--r2-action)] ${problem ? "border-[color:var(--r2-error)]" : "border-[color:var(--r2-stroke)]"}`}>
          <label htmlFor={id} className="block text-[15px] leading-[20px] text-[color:var(--r2-muted)]">Your question</label>
          <textarea
            ref={box} id={id} value={task} rows={4} maxLength={TASK_MAX} readOnly={busy}
            aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-problem ${id}-note` : `${id}-note`}
            onChange={(e) => setTask(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (signedIn) submit(); } }}
            className="mt-2 block min-h-[104px] w-full resize-none bg-transparent font-sans text-[18px] leading-[26px] text-ink focus:outline-none [field-sizing:content]"
          />
          {problem ? <p id={`${id}-problem`} role="alert" className="py-2 text-[13px] leading-[18px] text-[color:var(--r2-error)]">{problem}</p> : null}
          <div className="-ml-2 min-h-11">{task === brief.example && !busy ? <R2Inline onClick={edit}>Edit example</R2Inline> : null}</div>
        </div>
        <p id={`${id}-note`} className="mt-5 text-[16px] leading-[23px] text-[color:var(--r2-muted)]">Leave out account numbers and other private information.</p>
        <div className="mt-10 grid gap-2">
          {signedIn ? <R2Button type="submit" busy={busy}>{busy ? "Finding agents" : <>Find an agent <Arrow /></>}</R2Button> : <LoginButton variant="r2" />}
          <R2Button variant="text" href="/agents/all">Browse all agents</R2Button>
        </div>
      </form>
    </R2Page>
  );
}
