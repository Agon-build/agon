import type { FlowStatus } from "@/lib/agon/stage-view";
import type { StageEventKind } from "@/lib/agon/stage-types";
import { KIND_LABEL } from "@/lib/agon/stage-copy";

const STATUS_LABEL: Record<FlowStatus, string> = { settled: "Paid", pending: "Confirming", failed: "Not paid" };
const STATUS_INK: Record<FlowStatus, string> = { settled: "var(--r2-ok)", pending: "var(--r2-waiting)", failed: "var(--r2-error)" };

export function StatusMark({ status, label }: { status: FlowStatus; label?: string }) {
  return <span className="text-[13px] font-semibold leading-[18px]" style={{ color: STATUS_INK[status] }}>{label ?? STATUS_LABEL[status]}</span>;
}

const KIND_INK: Record<StageEventKind, string> = {
  hire: "var(--r2-action)", haggle: "var(--r2-attention)", refund: "var(--r2-ok)", fail: "var(--r2-error)", data: "var(--r2-waiting)", note: "var(--r2-muted)",
};

export function KindMark({ kind }: { kind: StageEventKind }) {
  return <span role="img" aria-label={KIND_LABEL[kind]} className="mt-[7px] inline-block size-2 shrink-0 rounded-full" style={{ background: KIND_INK[kind] }} />;
}
