"use client";
import { useState } from "react";

import { LimitSelect } from "@/components/stage/LimitSelect";
import { LoginButton } from "@/components/pengu/LoginButton";
import { Arrow } from "@/components/r2/ui";
import { HIRE_TODAY_NOTE } from "@/lib/agon/docs-content";

/// The question box on Home. Phones show the button once there is something to send, as the frame does.
export function Composer({ disabled, signedIn, draft, limit, onLimit, onSubmit }: {
  disabled: boolean;
  signedIn: boolean;
  draft: string;
  limit: string;
  onLimit: (max: string) => void;
  onSubmit: (question: string) => void;
}) {
  const [question, setQuestion] = useState(draft);
  const ready = question.trim().length >= 8 && question.trim().length <= 300;
  const submit = () => { if (ready && !disabled) onSubmit(question.trim()); };
  const action = disabled ? "Finding agents" : "Find an agent";
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="stage-print">
      <label htmlFor="ask-question" className="sr-only">
        What do you need done?
      </label>
      <div className="flex flex-col gap-2 rounded-[18px] border border-transparent bg-[color:var(--r2-soft)] p-2 focus-within:border-[color:var(--r2-stroke)] sm:flex-row sm:items-center md:rounded-[20px] md:border-[color:var(--r2-stroke)] md:bg-[color:var(--r2-surface)] md:p-3">
        <div className="flex min-w-0 flex-1">
          <svg aria-hidden viewBox="0 0 24 24" className="ml-3 mt-3 size-5 self-start shrink-0 text-[color:var(--r2-muted)]" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <textarea
            id="ask-question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            rows={1}
            maxLength={300}
            placeholder="Describe a task or find an agent"
            className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 font-sans text-[17px] leading-6 text-ink placeholder:text-ink-3 focus:outline-none [field-sizing:content] max-h-40"
          />
        </div>
        {signedIn ? <button type="submit" disabled={!ready || disabled} aria-busy={disabled || undefined} className={`${question.trim() ? "" : "max-sm:hidden "}r2-press inline-flex items-center justify-center gap-2 min-h-11 rounded-[12px] bg-[color:var(--r2-action)] px-5 text-[15px] font-semibold text-[color:var(--r2-on-action)] hover:bg-[color:var(--r2-action-hover)] active:bg-[color:var(--r2-action-press)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--r2-surface)] disabled:cursor-not-allowed disabled:bg-[color:var(--r2-action-disabled)] disabled:text-[color:var(--r2-on-action-disabled)] sm:shrink-0`}>{action}{disabled ? null : <Arrow />}</button> : null}
      </div>
      {!signedIn ? (
        <p className="mt-4 flex flex-wrap items-center gap-3"><LoginButton variant="r2" /><span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Browse freely. Sign in when you are ready to hire. You see the price before anything is paid.</span></p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {signedIn ? <p className="hidden min-w-0 md:block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{HIRE_TODAY_NOTE}</p> : null}
        <span className="ml-auto"><LimitSelect value={limit} disabled={disabled} onChange={onLimit} /></span>
      </div>
    </form>
  );
}
