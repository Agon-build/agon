/// Money in the reader's own currency (owner, 2026-12-25; the rules follow Karwan's).
/// One figure, in one currency, everywhere. Prices are kept and paid in dollars (USDC on Arc);
/// this only changes how they read. Without a fresh rate every figure is in dollars.
/// The site and the server each keep this file, and a backend test keeps the two equal.

export type Rate = { currency: string; perUsd: number; readAt: string };
export const DOLLARS: Rate = { currency: "USD", perUsd: 1, readAt: "" };

/// Which countries use a currency, from Unicode CLDR's list of legal tender, read 25 December 2026.
/// Only currencies the rate source covers are here.
const COUNTRIES: Record<string, string> = {
  AED: "AE", AFN: "AF", ALL: "AL", AMD: "AM", AOA: "AO", ARS: "AR", AUD: "AU CC CX HM KI NF NR TV", AWG: "AW", AZN: "AZ", BAM: "BA", BBD: "BB",
  BDT: "BD", BHD: "BH", BIF: "BI", BMD: "BM", BND: "BN", BOB: "BO", BRL: "BR", BSD: "BS", BTN: "BT", BWP: "BW", BYN: "BY", BZD: "BZ", CAD: "CA",
  CDF: "CD", CHF: "CH LI", CLP: "CL", CNY: "CN", COP: "CO", CRC: "CR", CUP: "CU", CVE: "CV", CZK: "CZ", DJF: "DJ", DKK: "DK FO GL", DOP: "DO",
  DZD: "DZ", EGP: "EG", ERN: "ER", ETB: "ET",
  EUR: "AD AT AX BE BG BL CY DE EA EE ES EU FI FR GF GP GR HR IC IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA XK YT", FJD: "FJ",
  FKP: "FK", GBP: "GB GG GS IM JE TA", GEL: "GE", GHS: "GH", GIP: "GI", GMD: "GM", GNF: "GN", GTQ: "GT", GYD: "GY", HKD: "HK", HNL: "HN", HTG: "HT",
  HUF: "HU", IDR: "ID", ILS: "IL PS", INR: "IN", IQD: "IQ", IRR: "IR", ISK: "IS", JMD: "JM", JOD: "JO", JPY: "JP", KES: "KE", KGS: "KG", KHR: "KH",
  KMF: "KM", KRW: "KR", KWD: "KW", KYD: "KY", KZT: "KZ", LAK: "LA", LBP: "LB", LKR: "LK", LRD: "LR", LSL: "LS", LYD: "LY", MAD: "EH MA", MDL: "MD",
  MGA: "MG", MKD: "MK", MMK: "MM", MNT: "MN", MOP: "MO", MRU: "MR", MUR: "MU", MVR: "MV", MWK: "MW", MXN: "MX", MYR: "MY", MZN: "MZ", NAD: "NA",
  NGN: "NG", NIO: "NI", NOK: "BV NO SJ", NPR: "NP", NZD: "CK NU NZ PN TK", OMR: "OM", PAB: "PA", PEN: "PE", PGK: "PG", PHP: "PH", PKR: "PK",
  PLN: "PL", PYG: "PY", QAR: "QA", RON: "RO", RSD: "RS", RUB: "RU", RWF: "RW", SAR: "SA", SBD: "SB", SCR: "SC", SDG: "SD", SEK: "SE", SGD: "SG",
  SHP: "AC SH", SLE: "SL", SOS: "SO", SRD: "SR", SSP: "SS", STN: "ST", SYP: "SY", SZL: "SZ", THB: "TH", TJS: "TJ", TMT: "TM", TND: "TN", TOP: "TO",
  TRY: "TR", TTD: "TT", TWD: "TW", TZS: "TZ", UAH: "UA", UGX: "UG", USD: "AS BQ DG EC FM GU IO MH MP PR PW SV TC TL UM US VG VI", UYU: "UY",
  UZS: "UZ", VES: "VE", VND: "VN", VUV: "VU", WST: "WS", XAF: "CF CG CM GA GQ TD", XCD: "AG AI DM GD KN LC MS VC", XCG: "CW SX",
  XOF: "BF BJ CI GW ML NE SN TG", XPF: "NC PF WF", YER: "YE", ZAR: "ZA", ZMW: "ZM", ZWG: "ZW",
};
const BY_COUNTRY = new Map(Object.entries(COUNTRIES).flatMap(([code, list]) => list.split(" ").map((c) => [c, code] as const)));

export const CURRENCIES: readonly string[] = Object.keys(COUNTRIES);
/// Shown first in the list, before anything is typed.
export const COMMON_CURRENCIES = ["NGN", "GHS", "KES", "ZAR", "EUR", "GBP", "INR", "BRL"] as const;

export const isCurrency = (code: unknown): code is string => typeof code === "string" && Object.hasOwn(COUNTRIES, code);
export const currencyOfCountry = (country: string | null | undefined): string | null => BY_COUNTRY.get((country ?? "").trim().toUpperCase()) ?? null;

/// The currency of the first browser language that names a country ("en-NG" is Nigeria).
export function currencyOfLanguages(languages: readonly string[]): string | null {
  for (const tag of languages) {
    const region = /[-_]([A-Za-z]{2})(?:[-_]|$)/.exec(tag)?.[1];
    const code = currencyOfCountry(region);
    if (code) return code;
  }
  return null;
}

const named = new Intl.DisplayNames(["en"], { type: "currency" });
export function currencyName(code: string): string {
  try { return named.of(code) ?? code; } catch { return code; }
}

/// Currencies whose code or name fits what was typed. Nothing typed shows the common ones.
export function findCurrencies(typed: string, limit = 8): string[] {
  const q = typed.trim().toLowerCase();
  if (!q) return [...COMMON_CURRENCIES];
  const starts = (code: string) => code.toLowerCase().startsWith(q) || currencyName(code).toLowerCase().startsWith(q);
  const found = CURRENCIES.filter((c) => c.toLowerCase().includes(q) || currencyName(c).toLowerCase().includes(q));
  return [...found.filter(starts), ...found.filter((c) => !starts(c))].slice(0, limit);
}

/// The source publishes once a day. After two days without a new reading, figures go back to dollars.
const MAX_AGE_MS = 48 * 3_600_000;
export function usableRate(rate: unknown, nowMs: number): Rate | null {
  const r = rate as Partial<Rate> | null;
  if (!r || typeof r !== "object" || !isCurrency(r.currency)) return null;
  if (r.currency === "USD") return DOLLARS;
  const age = nowMs - Date.parse(r.readAt ?? "");
  if (typeof r.perUsd !== "number" || !Number.isFinite(r.perUsd) || r.perUsd <= 0 || !(age < MAX_AGE_MS) || age < -MAX_AGE_MS) return null;
  return { currency: r.currency, perUsd: r.perUsd, readAt: r.readAt! };
}

/// One currency's rate out of the source's answer, or null when the answer cannot be trusted.
export function rateFrom(body: unknown, currency: string): Rate | null {
  const b = body as { result?: unknown; base_code?: unknown; time_last_update_unix?: unknown; rates?: Record<string, unknown> } | null;
  const perUsd = b?.rates?.[currency];
  if (b?.result !== "success" || b.base_code !== "USD" || typeof b.time_last_update_unix !== "number") return null;
  if (typeof perUsd !== "number" || !Number.isFinite(perUsd) || perUsd <= 0) return null;
  return { currency, perUsd, readAt: new Date(b.time_last_update_unix * 1000).toISOString() };
}

type Usd = string | number | null | undefined;
const asNumber = (usd: Usd): number | null => {
  if (usd === null || usd === undefined || (typeof usd === "string" && usd.trim() === "")) return null;
  const n = Number(usd);
  return Number.isFinite(n) ? n : null;
};

/// A dollar figure keeps every decimal it has. Another currency gets whole units from 100 up,
/// two decimals below that, and more only when two would lose the figure.
function digitsFor(usd: number, rate: Rate): number {
  const v = Math.abs(usd * rate.perUsd);
  if (rate.currency === "USD") return Math.max(2, (v.toFixed(6).split(".")[1] ?? "").replace(/0+$/, "").length);
  if (v === 0) return 2;
  return v >= 100 ? 0 : v >= 0.1 ? 2 : v >= 0.0001 ? 4 : 6;
}

function write(value: number, currency: string, digits: number): string {
  const form = (currencyDisplay: "symbol" | "narrowSymbol") => new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay, minimumFractionDigits: Math.min(digits, 2), maximumFractionDigits: digits }).format(value);
  // The short sign is used only when it cannot be read as another country's: "CA$5", never "$5" for Canada.
  const long = form("symbol");
  if (currency === "USD" || !long.includes(currency)) return long;
  const sign = signOf(currency);
  // Letters keep a space that never breaks the line ("Ksh 40"); a symbol sits against the figure ("₦40").
  return sign ? long.replace(new RegExp(`${currency}\\s?`), () => (/[A-Za-z.]$/.test(sign) ? `${sign}\u00a0` : sign)) : long;
}

const AMBIGUOUS = /^[$£¥]$/;
const signs = new Map<string, string | null>();
/// The sign people there use for their money ("₦", "Ksh", "GH₵"), or null when it has none of its own.
function signOf(currency: string): string | null {
  const known = signs.get(currency);
  if (known !== undefined) return known;
  const read = (locale: string) => new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(1).find((p) => p.type === "currency")?.value;
  const found = ["en", ...(COUNTRIES[currency] ?? "").split(" ").slice(0, 1).map((c) => `en-${c}`)].map(read).find((s) => s && s !== currency && !AMBIGUOUS.test(s)) ?? null;
  signs.set(currency, found);
  return found;
}

/// "₦73.27" for 0.0525. A value that is not a number is shown as it came.
export function money(usd: Usd, rate: Rate): string {
  const n = asNumber(usd);
  return n === null ? String(usd ?? "") : write(n * rate.perUsd, rate.currency, digitsFor(n, rate));
}

/// Lines that add up to their total on the page as well as underneath. What rounding leaves over
/// goes to the largest line. Lines that never added up are left alone.
export function moneyLines(parts: readonly Usd[], total: Usd, rate: Rate): { parts: string[]; total: string } {
  const values = parts.map(asNumber);
  const sum = asNumber(total);
  if (sum === null || values.some((v) => v === null)) return { parts: parts.map((p) => money(p, rate)), total: money(total, rate) };
  const nums = values as number[];
  // The total sets the decimals, with more only when a line would otherwise read as nothing.
  // Dollars are exact, so there every decimal of every line stays.
  const digits = rate.currency === "USD"
    ? Math.max(...[...nums, sum].map((v) => digitsFor(v, rate)))
    : [0, 2, 4, 6].find((d) => d >= digitsFor(sum, rate) && nums.every((v) => v === 0 || Math.round(Math.abs(v) * rate.perUsd * 10 ** d) > 0)) ?? 6;
  const unit = 10 ** digits;
  const rounded = nums.map((v) => Math.round(v * rate.perUsd * unit));
  const whole = Math.round(sum * rate.perUsd * unit);
  if (nums.length > 0 && Math.abs(nums.reduce((a, b) => a + b, 0) - sum) < 1e-9) {
    const largest = nums.reduce((best, v, i) => (v > nums[best]! ? i : best), 0);
    rounded[largest]! += whole - rounded.reduce((a, b) => a + b, 0);
  }
  return { parts: rounded.map((v) => write(v / unit, rate.currency, digits)), total: write(whole / unit, rate.currency, digits) };
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/// "$1 is ₦1,395.70, rate of 25 Dec". Null in dollars, where there is nothing to convert.
export function rateLine(rate: Rate): string | null {
  if (rate.currency === "USD") return null;
  return `$1 is ${write(rate.perUsd, rate.currency, rate.perUsd >= 1 ? 2 : 4)}, rate of ${DAY.format(new Date(rate.readAt))}`;
}

/// The exact dollars, for the places where money leaves: "You pay exactly $0.0525. $1 is …".
/// Null when the page already shows dollars.
export function exactLine(lead: string, usd: Usd, rate: Rate): string | null {
  const line = rateLine(rate);
  return line && asNumber(usd) !== null ? `${lead} ${money(usd, DOLLARS)}. ${line}.` : null;
}

/// Under a box typed in dollars: "About ₦1,396". Null when it would only repeat the box.
export function about(usd: Usd, rate: Rate): string | null {
  const n = asNumber(usd);
  return rate.currency === "USD" || n === null || n <= 0 ? null : `About ${money(n, rate)}`;
}

/// Figures inside a sentence the server wrote. The unit stays for plainMoney to put in words.
export function moneyInText(text: string, rate: Rate): string {
  const show = (v: string) => money(v.replaceAll(",", ""), rate);
  const N = String.raw`\$?(\d[\d,]*(?:\.\d+)?)`;
  return text
    .replace(new RegExp(String.raw`(?<![\d.,])${N}( (?:to|of|and) )(?=${N}(?: test| real)? USDC\b)`, "g"), (_m, v: string, word: string) => `${show(v)}${word}`)
    .replace(new RegExp(String.raw`(?<![\d.,])${N}(?=(?: test| real)? USDC\b)`, "g"), (_m, v: string) => show(v));
}

/// An approval's figures. Price and fee add up to the total; every other row is left as written.
export function approvalMoney(rows: readonly { label: string; value: string }[], rate: Rate): { label: string; value: string }[] {
  const at = (label: string) => /^([\d.]+) USDC$/.exec(rows.find((r) => r.label === label)?.value ?? "")?.[1];
  const lines = moneyLines([at("Price"), at("Agon routing fee")], at("Total"), rate);
  const shown: Record<string, string | undefined> = {
    Price: at("Price") && (at("Total") && at("Agon routing fee") ? lines.parts[0] : money(at("Price"), rate)),
    "Agon routing fee": at("Agon routing fee") && (at("Total") && at("Price") ? lines.parts[1] : money(at("Agon routing fee"), rate)),
    Total: at("Total") && lines.total,
    Amount: at("Amount") && money(at("Amount"), rate),
  };
  return rows.map((r) => (Object.hasOwn(shown, r.label) && shown[r.label] ? { ...r, value: `${shown[r.label]} USDC` } : r));
}

/// The dollars an approval moves, or null when it moves none.
export const approvalAmount = (rows: readonly { label: string; value: string }[]): string | null =>
  /^([\d.]+) USDC$/.exec(["Total", "Amount", "Price"].map((label) => rows.find((r) => r.label === label)?.value).find(Boolean) ?? "")?.[1] ?? null;
