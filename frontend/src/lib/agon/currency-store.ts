import { currencyOfLanguages, DOLLARS, isCurrency, usableRate, type Rate } from "./currency.ts";

/// The reader's currency on this device: one reading of the rate shared by every price on the page.
export type CurrencyState = {
  rate: Rate;
  /** What the person picked; null follows their country. */
  choice: string | null;
  /** The currency wanted, which has no figures yet while its rate is loading or missing. */
  wanted: string | null;
  status: "loading" | "ready" | "failed";
};
export const FIRST: CurrencyState = { rate: DOLLARS, choice: null, wanted: null, status: "loading" };

const CHOICE_KEY = "agon:currency";
const RATE_KEY = "agon:currency:rate";
const READ_AGAIN_MS = 3_600_000;

type Deps = {
  read: (key: string) => string | null;
  write: (key: string, value: string | null) => void;
  get: (currency: string | null) => Promise<{ currency?: unknown; rate?: unknown }>;
  languages: () => readonly string[];
  now: () => number;
};

export function currencyStore(deps: Deps) {
  let state = FIRST;
  let turn = 0;
  let checkedAt = 0;
  const listeners = new Set<() => void>();
  const set = (next: CurrencyState) => { state = next; listeners.forEach((l) => l()); };
  const choiceNow = () => { const c = deps.read(CHOICE_KEY); return isCurrency(c) ? c : null; };
  const kept = (choice: string | null): { rate: Rate; checkedAt: number } | null => {
    try {
      const k = JSON.parse(deps.read(RATE_KEY) ?? "null") as { choice?: unknown; rate?: unknown; checkedAt?: unknown } | null;
      const rate = k && k.choice === choice && typeof k.checkedAt === "number" ? usableRate(k.rate, deps.now()) : null;
      return rate ? { rate, checkedAt: k!.checkedAt as number } : null;
    } catch { return null; }
  };

  async function load(): Promise<void> {
    const mine = ++turn;
    const choice = choiceNow();
    const last = kept(choice);
    // The last reading shows at once. A new choice keeps the figures on screen until its rate is here.
    set(last ? { rate: last.rate, choice, wanted: last.rate.currency, status: "ready" } : { ...state, rate: usableRate(state.rate, deps.now()) ?? DOLLARS, choice, wanted: choice, status: "loading" });
    checkedAt = deps.now();
    if (last && deps.now() - last.checkedAt < READ_AGAIN_MS) { checkedAt = last.checkedAt; return; }
    let wanted = choice;
    let rate: Rate | null = null;
    try {
      let got = await deps.get(choice);
      const guess = isCurrency(got.currency) ? null : currencyOfLanguages(deps.languages());
      if (guess) got = await deps.get(guess);
      wanted = isCurrency(got.currency) ? got.currency : null;
      rate = wanted === null ? DOLLARS : usableRate(got.rate, deps.now());
      if (wanted !== null && rate && rate.currency !== wanted) rate = null;
    } catch { rate = null; }
    if (mine !== turn) return;
    if (rate) {
      deps.write(RATE_KEY, JSON.stringify({ choice, rate, checkedAt: deps.now() }));
      set({ rate, choice, wanted: rate.currency, status: "ready" });
    } else if (last) set({ rate: last.rate, choice, wanted: last.rate.currency, status: "ready" });
    else set({ rate: DOLLARS, choice, wanted, status: "failed" });
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1 && turn === 0) void load();
      return () => { listeners.delete(listener); };
    },
    /** Null goes back to following the country. */
    choose(currency: string | null): Promise<void> { deps.write(CHOICE_KEY, currency); return load(); },
    /** For a tab that comes back into view, or a choice made in another tab. */
    again(force = false): Promise<void> { return turn > 0 && (force || deps.now() - checkedAt >= READ_AGAIN_MS) ? load() : Promise.resolve(); },
    isKey: (key: string | null) => key === null || key === CHOICE_KEY,
  };
}

/// What the account was last told on this device, so the server hears about a currency once.
export const TOLD_KEY = "agon:currency:told";
export type Told = { address: string; choice: string | null; currency: string };

/// What to tell the server so emails and Telegram use the currency shown here, or null when there is
/// nothing new or the currency is not known yet. `now` marks a change the person made, which replaces
/// what another device saved; without it a currency they picked elsewhere stays.
export function toTell(state: CurrencyState, address: string, kept: string | null): { told: Told; now: boolean } | null {
  if (state.status === "loading" || (state.status === "failed" && state.wanted === null)) return null;
  const told: Told = { address, choice: state.choice, currency: state.wanted ?? "USD" };
  let last: Partial<Told> | null = null;
  try { last = JSON.parse(kept ?? "null") as Partial<Told> | null; } catch { /* told again */ }
  if (last?.address !== address) return { told, now: false };
  if (last.choice === told.choice && last.currency === told.currency) return null;
  return { told, now: last.choice !== told.choice };
}
