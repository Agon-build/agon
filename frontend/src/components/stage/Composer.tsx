"use client";
import { useState } from "react";

import { LimitSelect } from "@/components/stage/LimitSelect";
import { LoginButton } from "@/components/pengu/LoginButton";
import { HIRE_TODAY_NOTE } from "@/lib/agon/docs-content";
import { HIRE_EXAMPLES } from "@/lib/agon/hire-layout";
import type { HireCategory, HireCategoryId } from "@/lib/agon/stage-types";

/// The question box on Home.
/// A category chosen here goes with the question, so the choices stay inside it.
export function Composer({ disabled, signedIn, draft, limit, onLimit, onSubmit, categories = [] }: {
  disabled: boolean;
  signedIn: boolean;
  draft: string;
  limit: string;
  onLimit: (max: string) => void;
  onSubmit: (question: string, category?: HireCategoryId) => void;
  categories?: HireCategory[];
}) {
  const [question, setQuestion] = useState(draft);
  const [category, setCategory] = useState<HireCategoryId | "">("");
  const ready = question.trim().length >= 8 && question.trim().length <= 300;
  const submit = () => { if (ready && !disabled) onSubmit(question.trim(), category || undefined); };
  const action = disabled ? "Finding agents" : "Find agents";
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="stage-print">
      <label htmlFor="ask-question" className="sr-only">
        What do you need done?
      </label>
      <div className="flex flex-col gap-2 rounded-[18px] border border-transparent bg-[color:var(--r2-soft)] p-2 focus-within:border-[color:var(--r2-stroke)] sm:flex-row sm:items-center">
        <svg aria-hidden viewBox="0 0 24 24" className="ml-3 hidden size-5 shrink-0 text-[color:var(--r2-muted)] sm:block" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        <textarea
          id="ask-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          rows={1}
          maxLength={300}
          placeholder="Describe a task or find an agent"
          className="min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 font-sans text-[17px] leading-6 text-ink placeholder:text-ink-3 focus:outline-none [field-sizing:content] max-h-40"
        />
        {categories.length > 0 ? (
          <label className="sm:shrink-0">
            <span className="sr-only">Category</span>
            <select
              value={category} disabled={disabled} onChange={(e) => setCategory(e.target.value as HireCategoryId | "")}
              className="min-h-11 w-full rounded-[12px] border border-[color:var(--r2-stroke)] bg-[color:var(--r2-surface)] px-3 text-sm text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] sm:w-auto"
            >
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
        ) : null}
        {signedIn ? <button type="submit" disabled={!ready || disabled} aria-busy={disabled || undefined} className="r2-press min-h-11 rounded-[12px] bg-[color:var(--r2-action)] px-5 text-[15px] font-semibold text-[color:var(--r2-on-action)] hover:bg-[color:var(--r2-action-hover)] active:bg-[color:var(--r2-action-press)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--r2-surface)] disabled:cursor-not-allowed disabled:bg-[color:var(--r2-action-disabled)] disabled:text-[color:var(--r2-on-action-disabled)] sm:shrink-0">{action}</button> : null}
      </div>
      {!signedIn ? null : <p className="mt-3 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{HIRE_TODAY_NOTE}</p>}
      {!signedIn ? (
        <p className="mt-4 flex flex-wrap items-center gap-3"><LoginButton variant="r2" /><span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Browse freely. Sign in when you are ready to hire. You see the price before anything is paid.</span></p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[13px] text-[color:var(--r2-muted)]">Try</span>
        {HIRE_EXAMPLES.map((ex) => (
          <button key={ex} type="button" onClick={() => setQuestion(ex)} className="r2-press min-h-11 rounded-[12px] border border-[color:var(--r2-edge)] px-3 text-left text-[13px] leading-5 text-ink hover:border-[color:var(--r2-stroke)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{ex}</button>
        ))}
        <span className="ml-auto"><LimitSelect value={limit} disabled={disabled} onChange={onLimit} /></span>
      </div>
    </form>
  );
}
