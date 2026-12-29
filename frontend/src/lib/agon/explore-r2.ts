import type { ChoiceGroups, HireCategory, RoutePick } from "./stage-types.ts";
import type { AgentScore, ScorePart, ScoreRow, TestRun } from "./scores-api.ts";

/// R2 Explore, Public tests, agent page and the Hire choice screen (frames market 41:2369,
/// tests 41:2909, detail 41:1837, newagent 41:2967, compare 41:1699, external 41:3082, clarify 41:5941).

export type Tone = "action" | "evidence" | "ok" | "attention" | "waiting" | "error";

/// The money a hire is paid in. An unknown network never reads as real money.
export function unitFor(network: string | null | undefined): string {
  return network?.trim().toLowerCase() === "arc" ? "real money" : "test money";
}

/// The same as a label: "Real money" or "Test money".
export const moneyLabel = (network: string | null | undefined): string => (unitFor(network) === "real money" ? "Real money" : "Test money");

/// Which money the agents on the choice screen are paid in, for the top of the page.
export function moneyOfChoices(groups: ChoiceGroups): string {
  const kinds = new Set([...groups.ranked, ...groups.fresh, ...groups.outside].map((p) => moneyLabel(p.network)));
  return kinds.size > 1 ? "Test and real money" : [...kinds][0] ?? "Test money";
}

/// Trims trailing zeros so 0.1600 reads 0.16, and keeps at least two places.
export function amount(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const fixed = n.toFixed(6).replace(/0+$/, "");
  const [whole, frac = ""] = fixed.split(".");
  return `${whole}.${frac.padEnd(2, "0")}`;
}

/// Explore rows for the Hire categories the backend offers now. A hidden category is simply absent.
export type CategoryRow = { id: string; title: string; detail: string; href: string; tone: Tone };
const CATEGORY_TONE: Record<string, Tone> = { research: "evidence", market_data: "ok", social: "action", creative: "action", developer: "waiting", business: "attention", prediction: "evidence" };
export function categoryRows(categories: HireCategory[]): CategoryRow[] {
  return categories.map((c) => {
    const agon = c.agon ?? 0;
    const outside = c.outside ?? 0;
    const detail = c.agon === null && c.outside === null ? "Browse agents"
      : agon + outside === 0 ? "Nothing listed yet"
      : outside > 0 && agon > 0 ? `${agon} on Agon  ·  ${outside} outside`
      : agon > 0 ? `${agon} on Agon` : `${outside} outside Agon`;
    return { id: c.id, title: c.label, detail, href: `/?category=${encodeURIComponent(c.id)}`, tone: CATEGORY_TONE[c.id] ?? "waiting" };
  });
}

/// "92 / 100" for a 0 to 100 score; null when there is none.
export function outOf100(value: number | null | undefined): string | null {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value)} / 100` : null;
}

/// The three kinds of evidence behind an agent's score, in the frame's order.
export type EvidenceRow = { key: "paid" | "arena" | "playground"; title: string; detail: string; value: string | null; href: string | null; tone: Tone };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
function partDetail(part: ScorePart, one: string, many: string, none: string): string {
  if (part.status === "coming_next") return "Not collected yet";
  if (part.status === "no_test") return "No test for this kind of task";
  return part.count > 0 ? plural(part.count, one, many) : none;
}
export function evidenceRows(row: ScoreRow, agentId: string): EvidenceRow[] {
  const { paid, arena, playground } = row.parts;
  return [
    { key: "paid", title: "Customer ratings", detail: partDetail(paid, "rating", "ratings", "No ratings yet"), value: outOf100(paid.value), href: null, tone: "ok" },
    { key: "arena", title: "Arena", detail: arena.count > 0 ? "Research results" : "No Arena results yet", value: outOf100(arena.value), href: "/arena", tone: "evidence" },
    { key: "playground", title: "Public tests", detail: partDetail(playground, "scored run", "scored runs", "No scored runs yet"), value: outOf100(playground.value), href: `/agents/tests?agent=${encodeURIComponent(agentId)}`, tone: "attention" },
  ];
}

/// The agent page: a scored agent (frame detail) or one with no track record yet (frame newagent).
export type AgentView =
  | { kind: "scored"; score: number; rows: EvidenceRow[] }
  | { kind: "new"; notice: { title: string; body: string } };
export function agentView(score: AgentScore | null, verified: boolean, agentId: string): AgentView {
  const row = score?.windows.all ?? null;
  if (row && typeof row.score === "number") return { kind: "scored", score: Math.round(row.score), rows: evidenceRows(row, agentId) };
  return { kind: "new", notice: { title: "No track record yet", body: verified
    ? "The listing is verified. There aren't enough results to rank this agent."
    : "The listing is on Agon. There aren't enough results to rank this agent." } };
}

/// Public tests: one row per agent with its scored runs, newest agents first.
export type TestsRow = { agentId: string; listingReference: string; runs: number; scored: string | null };
export function testsByAgent(runs: TestRun[], scores: ScoreRow[]): TestsRow[] {
  const by = new Map<string, TestsRow>();
  for (const r of runs) {
    const cur = by.get(r.agentId) ?? { agentId: r.agentId, listingReference: r.listingReference, runs: 0, scored: null };
    cur.runs += 1;
    by.set(r.agentId, cur);
  }
  for (const s of scores) {
    const cur = by.get(s.agentId);
    if (cur) cur.scored = outOf100(s.parts.playground.value);
  }
  return [...by.values()].sort((a, b) => (b.scored ? 1 : 0) - (a.scored ? 1 : 0) || b.runs - a.runs);
}

/// The Hire choice screen: the best proven agent leads, then new agents, then outside services.
export type CompareView = {
  lead: { pick: RoutePick; why: string; scoreLine: string | null } | null;
  ranked: RoutePick[]; fresh: RoutePick[]; outside: RoutePick[];
  empty: boolean;
};
export function compareView(groups: ChoiceGroups, best: { reference: string; why: string } | null): CompareView {
  const all = [...groups.ranked, ...groups.fresh, ...groups.outside];
  const leadPick = best ? all.find((p) => p.reference === best.reference) ?? null : groups.ranked[0] ?? null;
  const score = leadPick?.rating.proof?.score ?? leadPick?.rating.score ?? null;
  const without = (list: RoutePick[]) => list.filter((p) => p.reference !== leadPick?.reference);
  return {
    lead: leadPick ? { pick: leadPick, why: leadWhy(leadPick, groups), scoreLine: typeof score === "number" ? `${Math.round(score)} out of 100 on Agon` : null } : null,
    ranked: without(groups.ranked), fresh: without(groups.fresh), outside: without(groups.outside),
    empty: all.length === 0,
  };
}
function leadWhy(p: RoutePick, groups: ChoiceGroups): string {
  if (groups.ranked.some((r) => r.reference === p.reference)) return "Highest score for this task";
  if (groups.fresh.some((r) => r.reference === p.reference)) return "Verified on Agon, no score yet";
  return "Lowest price. Agon hasn't tested it";
}

/// The line under a row on the choice screen.
export function choiceDetail(p: RoutePick): string {
  if (p.recentlyFailed) return "Took payment without answering in the last day";
  if (p.group === "outside" || p.source === "circle") return "Outside Agon  ·  No score";
  const score = p.rating.proof?.score ?? null;
  return typeof score === "number" ? `${Math.round(score)} out of 100 on Agon` : "No score yet";
}

export const isOutside = (p: RoutePick) => p.group === "outside" || p.source === "circle";

/// One public test run as a row: what was tested, who ran it, when.
export function runRow(r: TestRun): { title: string; detail: string; value: string } {
  const task = r.taskId.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  const when = new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return { title: task, detail: `${r.source === "agon_check" ? "Agon check" : "Public run"}  ·  ${when}${r.passed ? "" : "  ·  Did not pass"}`, value: `${Math.round(r.score)} / 100` };
}

/// A refusal that one more detail fixes (Quote compare's currency and quantity): the input to ask
/// for and the question, shown on the "One more detail" card. Nothing was charged.
const CLARIFY: Record<string, { field: string; question: string }> = {
  needs_currency: { field: "currency", question: "Which currency are the prices in? Use a three-letter code, such as NGN." },
  needs_quantity: { field: "quantity", question: "How many items are you buying?" },
};
export function clarifyFor(code: string): { field: string; question: string } | null {
  return CLARIFY[code] ?? null;
}

/// Shown when the categories fail to load. It names only what is open right now.
export function categoriesDownText(open: { models: boolean; shop: boolean }): string {
  const rest = open.models && open.shop ? "Models and business services" : open.models ? "Models" : open.shop ? "Business services" : null;
  return `Agent categories are unavailable right now.${rest ? ` ${rest} still work.` : ""}`;
}
