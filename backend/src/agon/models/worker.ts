/// Finishes requests a restart left open. It only decides by age what has gone
/// stale; service.ts does the work. It never sends anything to Anthropic.

import { RETRY_CHARGE_MS, type ModelService } from "./service.ts";
import type { ModelRequest, ModelStore } from "./store.ts";

export const WORKER_EVERY_MS = 60_000;
const RESERVED_MS = 2 * 60_000;
/// Longer than the provider's 90-second limit, so a live call is never cut off.
const RUNNING_MS = 3 * 60_000;
/// Time for a charge sent at the last second to land before the chain is asked.
const AFTER_DEADLINE_MS = 15_000;
const BATCH = 100;

export async function runModelWorker(d: {
  store: ModelStore;
  service: Pick<ModelService, "charge" | "close" | "resolve">;
  now: () => Date;
  log: (m: string) => void;
}): Promise<void> {
  const step = (r: ModelRequest): Promise<void> | null => {
    const now = d.now().getTime();
    if (r.state === "reserved") return now - r.updatedAt.getTime() > RESERVED_MS ? d.service.close(r, "interrupted") : null;
    if (r.state === "running") return now - r.updatedAt.getTime() > RUNNING_MS ? d.service.close(r, "interrupted") : null;
    const deadline = r.signatureDeadline?.getTime() ?? 0;
    if (now < deadline) return r.state === "answered" || now - r.updatedAt.getTime() > RETRY_CHARGE_MS ? d.service.charge(r) : null;
    if (r.state === "answered") return d.service.close(r, "payment_failed"); // never sent to Circle, and no longer chargeable
    return now > deadline + AFTER_DEADLINE_MS ? d.service.resolve(r) : null;
  };
  for (const r of await d.store.open(BATCH)) {
    try {
      await step(r);
    } catch (e) {
      d.log(`request ${r.id}: recovery failed, ${(e as Error).name}`);
    }
  }
  const { expired, erased } = await d.store.tidy(d.now());
  if (expired || erased) d.log(`erased the text of ${expired} unused quotes and ${erased} old requests`);
}
