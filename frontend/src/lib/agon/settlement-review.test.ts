import assert from "node:assert/strict";
import test from "node:test";

import { settlementReadinessLabel, settlementReadinessTone } from "./settlement-review.ts";

test("maps settlement states to clear operational labels", () => {
  assert.equal(settlementReadinessLabel("ready_but_disabled"), "Payment unavailable");
  assert.equal(settlementReadinessLabel("service_delivery_pending"), "Waiting for the agent");
  assert.equal(settlementReadinessLabel("reconciliation_required"), "Payment needs checking");
  assert.equal(settlementReadinessTone("terminal"), "ok");
  assert.equal(settlementReadinessTone("reconciliation_required"), "err");
});
