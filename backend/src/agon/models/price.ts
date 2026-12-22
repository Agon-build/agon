/// The sums for one model reply. Whole numbers only: money is USDC base units
/// (6 decimals) and a rate is base units per million tokens, so $0.10 per
/// million is 100,000 and nothing is ever a fraction.

export type Rates = { inputPerM: bigint; outputPerM: bigint };

const MILLION = 1_000_000n;

/// The cost of some tokens at one rate, rounded up to a whole unit.
export function part(tokens: number, perM: bigint): bigint {
  if (!Number.isSafeInteger(tokens) || tokens < 0) throw new Error("tokens must be a whole number");
  return (BigInt(tokens) * perM + MILLION - 1n) / MILLION;
}

/// Anthropic calls its token count an estimate, so the maximum allows for a
/// little more: 50 tokens or 5%, whichever is larger.
export function inputBound(counted: number): number {
  return counted + Math.max(50, Math.ceil(counted / 20));
}

export function maximumFor(i: { counted: number; replyLimit: number; rates: Rates; fee: bigint }) {
  const bound = inputBound(i.counted);
  const input = part(bound, i.rates.inputPerM);
  const reply = part(i.replyLimit, i.rates.outputPerM);
  return { inputBound: bound, input, reply, fee: i.fee, maximum: input + reply + i.fee };
}

/// What was used, never above the approved maximum. `absorbed` is the part over
/// it, which Agon pays.
export function chargeFor(i: { inputTokens: number; outputTokens: number; rates: Rates; fee: bigint; maximum: bigint }) {
  const input = part(i.inputTokens, i.rates.inputPerM);
  const reply = part(i.outputTokens, i.rates.outputPerM);
  const used = input + reply + i.fee;
  const charge = used > i.maximum ? i.maximum : used;
  return { input, reply, fee: i.fee, charge, absorbed: used - charge };
}
