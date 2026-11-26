/// The countries the shop sells in. Adding a country is one row here and a test.
/// The currency is for display only: balances and prices are held in test USDC.

export type CountryCode = "NG" | "KE" | "GH";
export type CurrencyCode = "NGN" | "KES" | "GHS";

export type Country = { code: CountryCode; name: string; currency: CurrencyCode; symbol: string };

export const COUNTRIES: readonly Country[] = Object.freeze([
  { code: "NG", name: "Nigeria", currency: "NGN", symbol: "₦" },
  { code: "KE", name: "Kenya", currency: "KES", symbol: "KSh" },
  { code: "GH", name: "Ghana", currency: "GHS", symbol: "GH₵" },
]);

export function countryOf(code: string): Country | null {
  const want = code.trim().toUpperCase();
  return COUNTRIES.find((c) => c.code === want) ?? null;
}

export const CURRENCIES: readonly CurrencyCode[] = COUNTRIES.map((c) => c.currency);
