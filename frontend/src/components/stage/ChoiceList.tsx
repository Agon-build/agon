"use client";
import Link from "next/link";
import { useState } from "react";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { FoldedFan } from "@/components/r2/HomeChoices";
import { Arrow, IconTile, R2Button, R2Notice } from "@/components/r2/ui";
import { LimitSelect } from "@/components/stage/LimitSelect";
import { useMoney } from "@/hooks/useMoney";
import { choiceDetail, compareView, isOutside, moneyLabel, unitFor } from "@/lib/agon/explore-r2";
import { bestChoice } from "@/lib/agon/choice-view";
import { overLimit } from "@/lib/agon/hire-panel";
import { CHOICES_COPY } from "@/lib/agon/stage-copy";
import type { ChoiceGroups, HireCategory, HireCategoryId, RoutePick, RouteSourceStatus } from "@/lib/agon/stage-types";

const SHOWN = 3;

/// R2 key "compare" (frame 41:1699): the best proven agent leads, then other ranked agents,
/// new agents and outside services. Choosing one goes on to its exact price; nothing is paid here.
export function ChoiceList({ category, categories, groups, sources, busy, limit, onLimit, selected = null, onChoose, onCategory, onCancel }: {
  category: HireCategoryId;
  categories: HireCategory[];
  groups: ChoiceGroups;
  sources: RouteSourceStatus[];
  busy: boolean;
  limit: string;
  onLimit: (max: string) => void;
  selected?: string | null;
  onChoose: (p: RoutePick) => void;
  onCategory: (id: HireCategoryId) => void;
  onCancel: () => void;
}) {
  const circleDown = sources.some((s) => s.id === "circle" && s.status === "unavailable");
  const view = compareView(groups, bestChoice(groups));
  const [picked, setPicked] = useState<string | null>(selected);
  const all = [...groups.ranked, ...groups.fresh, ...groups.outside];
  const over = (p: RoutePick) => overLimit(p.total, limit);
  // An agent inside the limit is picked first when the best one costs more.
  const current = all.find((p) => p.reference === (picked ?? selected)) ?? (view.lead && !over(view.lead.pick) ? view.lead.pick : all.find((p) => !over(p) && !p.recentlyFailed)) ?? view.lead?.pick ?? null;
  const blocked = current !== null && over(current);

  return (
    <section aria-label="Choose an agent" className="stage-print">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {categories.length > 0 ? (
          <label className="flex items-center gap-2">
            <span className="sr-only">{CHOICES_COPY.change}</span>
            <select
              value={category} disabled={busy} onChange={(e) => onCategory(e.target.value as HireCategoryId)}
              className="min-h-11 max-w-[16rem] rounded-[12px] bg-[color:var(--r2-soft)] px-3 text-[15px] text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]"
            >
              {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
        ) : <span />}
        <LimitSelect value={limit} disabled={busy} onChange={onLimit} />
        <button type="button" onClick={onCancel} disabled={busy} className="ml-auto min-h-11 px-2 text-[15px] font-semibold text-[color:var(--r2-action)] hover:underline disabled:opacity-60">Edit request</button>
      </div>

      {view.empty ? (
        <div className="mt-6 grid gap-2">
          <R2Notice tone="waiting" title="No agent fits yet">{CHOICES_COPY.empty}{circleDown ? ` ${CHOICES_COPY.circleDown}` : ""}</R2Notice>
          <R2Button variant="text" href="/docs/developers#mcp">{CHOICES_COPY.listOne}</R2Button>
        </div>
      ) : (
        <div role="radiogroup" aria-label="Pick an agent" className="mt-4">
          {view.lead ? <Lead pick={view.lead.pick} why={view.lead.why} scoreLine={view.lead.scoreLine} over={over(view.lead.pick)} checked={current?.reference === view.lead.pick.reference} busy={busy} onPick={() => setPicked(view.lead!.pick.reference)} /> : null}
          <Group title="Also ranked on Agon" items={view.ranked} over={over} busy={busy} current={current?.reference ?? null} onPick={setPicked} />
          <Group title="New on Agon" items={view.fresh} over={over} busy={busy} current={current?.reference ?? null} onPick={setPicked} />
          <Group title="Other services" items={view.outside} over={over} busy={busy} current={current?.reference ?? null} onPick={setPicked} down={circleDown} />
          {current ? (
            <div className="mt-8">
              <R2Button onClick={() => onChoose(current)} disabled={busy || blocked} busy={busy}>Continue with {current.name} <Arrow /></R2Button>
              <p role="status" className="mt-2 text-center text-[13px] text-[color:var(--r2-muted)]">{blocked ? "Over your limit. Raise it to continue." : `${unitFor(current.network) === "real money" ? "Paid in real money. " : ""}You see the exact price before you pay.`}</p>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function Lead({ pick, why, scoreLine, over, checked, busy, onPick }: { pick: RoutePick; why: string; scoreLine: string | null; over: boolean; checked: boolean; busy: boolean; onPick: () => void }) {
  const outside = isOutside(pick);
  const { show } = useMoney();
  return (
    <div className={`rounded-[20px] p-5 ${checked ? "ring-2 ring-[color:var(--r2-evidence)]" : ""}`} style={{ background: "var(--r2-evidence-surface)" }}>
      <button type="button" role="radio" aria-checked={checked} disabled={busy} onClick={onPick} className="flex w-full items-start justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:opacity-60">
        <span className="min-w-0">
          <span className="block break-words text-[21px] font-bold leading-[28px] text-ink">{pick.name}</span>
          <span className="r2-num mt-0.5 block text-[15px] text-ink">{show(pick.total)} {unitFor(pick.network)}{over ? "  ·  Over your limit" : ""}</span>
          <span className="mt-3 block text-[17px] font-bold leading-[22px] text-ink">{why}</span>
          {scoreLine ? <span className="mt-0.5 block text-[15px] text-ink">{scoreLine}</span> : null}
        </span>
        <FoldedFan className="h-[67px] w-[90px] shrink-0" />
      </button>
      {!outside ? (
        <Link href={`/agents/${encodeURIComponent(pick.reference)}`} className="mt-3 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-[color:var(--r2-evidence)] hover:underline">See the evidence <Arrow /></Link>
      ) : null}
    </div>
  );
}

function Group({ title, items, over, busy, current, onPick, down }: { title: string; items: RoutePick[]; over: (p: RoutePick) => boolean; busy: boolean; current: string | null; onPick: (ref: string) => void; down?: boolean }) {
  const [all, setAll] = useState(false);
  const { show } = useMoney();
  if (items.length === 0 && !down) return null;
  const shown = all ? items : items.filter((p, i) => i < SHOWN || p.reference === current);
  return (
    <div className="mt-6">
      <h3 className="text-[18px] font-bold leading-[24px] text-ink">{title}</h3>
      {down && items.length === 0 ? <p className="mt-2 text-[15px] text-[color:var(--r2-muted)]">{CHOICES_COPY.circleDown}</p> : null}
      <ul>
        {shown.map((p) => {
          const checked = p.reference === current;
          const outside = isOutside(p);
          return (
            <li key={p.reference}>
              <button type="button" role="radio" aria-checked={checked} disabled={busy} onClick={() => onPick(p.reference)}
                className="r2-press flex min-h-[72px] w-full items-center gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] disabled:opacity-60">
                <IconTile tone={outside ? "waiting" : p.group === "new" ? "ok" : "evidence"}><ExploreIcon name={outside ? "model" : p.group === "new" ? "book" : "play"} /></IconTile>
                <span className="min-w-0 flex-1 border-b border-[color:var(--r2-edge)] py-4">
                  <span className="block break-words text-[16px] font-semibold leading-[22px] text-ink">{p.name}</span>
                  <span className="mt-0.5 block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{choiceDetail(p)}{over(p) ? "  ·  Over your limit" : ""}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="r2-num block text-[15px] font-medium leading-[20px] text-ink">{show(p.total)}</span>
                  <span className="block text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{moneyLabel(p.network)}</span>
                </span>
                <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${checked ? "border-[color:var(--r2-action)]" : "border-[color:var(--r2-stroke)]"}`}>
                  {checked ? <span className="size-2.5 rounded-full bg-[color:var(--r2-action)]" /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {items.length > shown.length ? (
        <button type="button" onClick={() => setAll(true)} className="mt-2 min-h-11 text-[15px] font-semibold text-[color:var(--r2-action)] hover:underline">Show {items.length - shown.length} more</button>
      ) : null}
    </div>
  );
}
