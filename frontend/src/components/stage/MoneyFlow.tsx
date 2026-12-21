import { flattenPayments } from "@/lib/agon/stage-view";
import type { ReceiptNode } from "@/lib/agon/stage-types";
import { PaymentList } from "./PaymentList";

/// The payments of a job beside its answer, in the order the money moved.
export function MoneyFlow({ receipt, unit }: { receipt: ReceiptNode | null; unit: string }) {
  return (
    <section aria-labelledby="flow-heading" className="rounded-[20px] bg-[color:var(--r2-soft)] px-5 pb-2 pt-5">
      <h3 id="flow-heading" className="text-[17px] font-semibold leading-[24px] text-ink">Payments</h3>
      <PaymentList rows={flattenPayments(receipt)} unit={unit} empty="Payments appear here as they land on Arc." />
    </section>
  );
}
