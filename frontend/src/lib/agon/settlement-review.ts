import type { X402SettlementReadinessView } from "./types";

export function settlementReadinessLabel(status: X402SettlementReadinessView["status"]): string {
  switch (status) {
    case "authorization_required": return "Wallet approval needed";
    case "ready_but_disabled": return "Payment unavailable";
    case "ready": return "Ready to pay";
    case "service_delivery_pending": return "Waiting for the agent";
    case "reconciliation_required": return "Payment needs checking";
    case "terminal": return "Complete";
  }
}

export function settlementReadinessTone(status: X402SettlementReadinessView["status"]): "warn" | "ok" | "err" {
  switch (status) {
    case "terminal":
    case "ready": return "ok";
    case "reconciliation_required": return "err";
    default: return "warn";
  }
}
