/// The shop's shelf. A service can be ordered only when the server settings
/// give it a price and the listing that does the work.

export type ServiceKey = "brand-video" | "product-photos" | "brand-kit" | "social-pack" | "books";
export type ShopServiceKey = ServiceKey | "test-service";
export type PayKind = "per-call" | "escrow";

export type ShelfService = {
  key: ShopServiceKey;
  title: string;
  youGet: string;
  pay: PayKind;
  samplePriceUsdCents: number | null;
  priceUsdCents: number | null;
  deliveryTime: string;
  listingRef: string | null;
  /** Where the sample (or the whole per call order) is paid and asked for. */
  callUrl: string | null;
  orderable: boolean;
};

type Base = Pick<ShelfService, "key" | "title" | "youGet" | "pay" | "deliveryTime">;

const BASE: readonly Base[] = [
  { key: "brand-video", title: "Brand video", youGet: "A 15 or 30 second video for your business, made from your logo and photos.", pay: "escrow", deliveryTime: "Within 2 days" },
  { key: "product-photos", title: "Product photos", youGet: "Clean shop photos from your phone pictures, sized for WhatsApp, Instagram and Jumia.", pay: "per-call", deliveryTime: "Within minutes" },
  { key: "brand-kit", title: "Logo and brand kit", youGet: "A logo, colours, fonts and a one page brand guide.", pay: "escrow", deliveryTime: "Within 2 days" },
  { key: "social-pack", title: "Social posts pack", youGet: "A week of posts: a caption and a matching picture for each day.", pay: "escrow", deliveryTime: "Within 2 days" },
  { key: "books", title: "Books and invoices", youGet: "Your receipts and statements as a monthly sheet of sales and costs, plus invoices.", pay: "per-call", deliveryTime: "Within an hour" },
];

export const SERVICE_KEYS: readonly ServiceKey[] = BASE.map((b) => b.key as ServiceKey);

type Setting = { listingRef: string; callUrl: string; priceUsdCents: number; samplePriceUsdCents: number | null };

function httpsUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) ? u.toString() : null;
  } catch {
    return null;
  }
}

function settingOf(raw: unknown): Setting | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.listingRef !== "string" || r.listingRef.trim() === "") return null;
  const callUrl = httpsUrl(r.callUrl);
  if (!callUrl) return null;
  if (!Number.isInteger(r.priceUsdCents) || (r.priceUsdCents as number) <= 0) return null;
  const sample = r.samplePriceUsdCents;
  if (sample !== undefined && sample !== null && (!Number.isInteger(sample) || (sample as number) < 0)) return null;
  return { listingRef: r.listingRef.trim(), callUrl, priceUsdCents: r.priceUsdCents as number, samplePriceUsdCents: (sample as number | null | undefined) ?? null };
}

/// AGON_SHOP_SERVICES is a JSON map of service key to its setting. Any fault in
/// it turns every service off, so a typo never sells the wrong thing.
function settingsFrom(env: NodeJS.ProcessEnv): Map<ServiceKey, Setting> {
  const out = new Map<ServiceKey, Setting>();
  const raw = env.AGON_SHOP_SERVICES;
  if (!raw) return out;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return new Map();
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return new Map();
  for (const [key, value] of Object.entries(parsed)) {
    if (!SERVICE_KEYS.includes(key as ServiceKey)) return new Map();
    const s = settingOf(value);
    if (!s) return new Map();
    out.set(key as ServiceKey, s);
  }
  return out;
}

function withSetting(base: Base, s: Setting | null): ShelfService {
  return {
    ...base,
    samplePriceUsdCents: s?.samplePriceUsdCents ?? null,
    priceUsdCents: s?.priceUsdCents ?? null,
    listingRef: s?.listingRef ?? null,
    callUrl: s?.callUrl ?? null,
    orderable: s !== null,
  };
}

export function shelf(env: NodeJS.ProcessEnv): ShelfService[] {
  const settings = settingsFrom(env);
  return BASE.map((b) => withSetting(b, settings.get(b.key as ServiceKey) ?? null));
}

/// The hidden test service: set by AGON_SHOP_TEST_SERVICE (a setting plus `pay`),
/// never on the shelf, used for the production checks.
function testService(env: NodeJS.ProcessEnv): ShelfService | null {
  const raw = env.AGON_SHOP_TEST_SERVICE;
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const s = settingOf(parsed);
  const pay = (parsed as { pay?: unknown }).pay;
  if (!s || (pay !== "escrow" && pay !== "per-call")) return null;
  return withSetting({ key: "test-service", title: "Test service", youGet: "A fixed test result.", pay, deliveryTime: "Within minutes" }, s);
}

export function shopServiceFor(key: string, env: NodeJS.ProcessEnv): ShelfService | null {
  if (key === "test-service") return testService(env);
  return shelf(env).find((s) => s.key === key) ?? null;
}
