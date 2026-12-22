import { answerView } from "@/lib/agon/route-view";
import type { LiveView } from "@/lib/agon/stage-types";
import { unitFor } from "@/lib/agon/explore-r2";
import { failureText } from "@/lib/agon/stage-copy";
import { isTerminal, ledgerRows, workingNotice } from "@/lib/agon/stage-view";
import { AnswerCard, AnswerWarning } from "./AnswerCards";
import { HaggleTape } from "./HaggleTape";
import { LedgerTape } from "./LedgerTape";
import { MoneyFlow } from "./MoneyFlow";
import { ProbabilityDuel } from "./ProbabilityDuel";

/// R2 status callout (frames pending 41:2115, rejected 41:4371): the status word in the tone's
/// colour, then one plain sentence. Colour is never the only signal.
const NOTICE_TONE = {
  attention: { ink: "var(--r2-attention)", surface: "var(--r2-attention-surface)" },
  waiting: { ink: "var(--r2-waiting)", surface: "var(--r2-waiting-surface)" },
  error: { ink: "var(--r2-error)", surface: "var(--r2-error-surface)" },
} as const;
function Notice({ tone, eyebrow, title, body }: { tone: keyof typeof NOTICE_TONE; eyebrow: string; title: string; body: string }) {
  return (
    <section role="status" className="stage-print rounded-[20px] p-5" style={{ background: NOTICE_TONE[tone].surface }}>
      <p className="text-[16px] font-semibold leading-[22px]" style={{ color: NOTICE_TONE[tone].ink }}>{eyebrow}</p>
      <h2 className="mt-1 break-words text-[20px] font-bold leading-[26px] text-ink">{title}</h2>
      <p className="mt-2 text-[15px] leading-[22px] text-ink">{body}</p>
    </section>
  );
}

/// One job, shown the same way in the app, the receipt and the approval page. The receipt lists the
/// payments itself and is one column, so it leaves the payments panel out.
export function RunView({ live, receipt = false }: { live: LiveView; receipt?: boolean }) {
  const forecaster = live.receipt?.children[0]?.label ?? live.answer?.forecaster.name ?? "Forecaster";
  const routed = !live.answer && live.phase === "answered" ? answerView(live.result) : null;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] gap-6 ${receipt ? "" : "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"}`}>
      {/* Answers can hold long addresses with no spaces; every line here may break inside a word. */}
      <div className="grid min-w-0 break-words grid-cols-[minmax(0,1fr)] content-start gap-6">
        {live.warning ? <AnswerWarning warning={live.warning} /> : null}
        {live.answer ? <ProbabilityDuel answer={live.answer} /> : null}
        {routed ? <AnswerCard view={routed} /> : null}
        {live.phase === "refunded" ? <Notice tone="attention" eyebrow="Refunded" title="No answer this time" body={`${failureText(live.failure)} Your payment was refunded; the refund is listed under Payments.`} /> : null}
        {live.phase === "failed" ? <Notice tone="error" eyebrow="Not delivered" title="The job did not finish" body={failureText(live.failure)} /> : null}
        {live.phase === "quoted" ? <Notice tone="attention" eyebrow="Nothing was charged" title="This quote was not paid" body="Nothing was charged. Ask again for a fresh price." /> : null}
        {!isTerminal(live.phase) ? (
          <Notice tone={live.phase === "paying" ? "attention" : "waiting"} eyebrow={live.phase === "paying" ? "No action needed" : "Working"} {...workingNotice(live.phase === "paying" ? "paying" : "working", live.receipt)} />
        ) : null}
        {live.haggle.length > 0 ? <HaggleTape steps={live.haggle} seller={forecaster} /> : null}
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-6">
        {receipt ? null : <MoneyFlow receipt={live.receipt} unit={unitFor(live.network)} />}
        {/* A job with no steps to show (a direct hire) does not need an empty steps panel once it is done. */}
        {live.events.length > 0 || !isTerminal(live.phase) ? <LedgerTape rows={ledgerRows(live.events, live.startedAt)} working={!isTerminal(live.phase)} /> : null}
      </div>
    </div>
  );
}
