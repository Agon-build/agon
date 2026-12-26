"use client";

import { useEffect } from "react";

import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/hooks/useMoney";
import { AGON_PREVIEW_MODE } from "@/lib/agon/client";
import { TOLD_KEY, toTell } from "@/lib/agon/currency-store";
import { saveCurrency } from "@/lib/agon/stage";

/// Mounted once: tells a signed-in account's currency to the server, for emails and Telegram.
/// A failed save is tried again on the next page load. Renders nothing.
export function CurrencySync() {
  const { me } = useAuth();
  const { status, choice, wanted, rate } = useCurrency();
  const address = me?.address ?? null;
  useEffect(() => {
    if (!address || AGON_PREVIEW_MODE) return;
    try {
      const tell = toTell({ status, choice, wanted, rate }, address, window.localStorage.getItem(TOLD_KEY));
      if (!tell) return;
      void saveCurrency({ currency: tell.told.currency, picked: tell.told.choice !== null, now: tell.now })
        .then(() => window.localStorage.setItem(TOLD_KEY, JSON.stringify(tell.told)))
        .catch(() => undefined);
    } catch { /* storage is blocked: messages stay in the last saved currency */ }
  }, [address, status, choice, wanted, rate]);
  return null;
}
