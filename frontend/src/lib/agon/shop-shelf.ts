import { SHOP_COPY } from "./shop-copy.ts";

/// What GET /agon/shop/shelf returns.
export type ShopMoney = { amount: number; currency: string; rateLine?: string; note?: string };
export type ShopShelfService = {
  key: string; title: string; youGet: string; pay: "per-call" | "escrow"; deliveryTime: string; orderable: boolean;
  price: ShopMoney | null; samplePrice: ShopMoney | null;
};
export type ShopCountry = { code: string; name: string; currency: string; symbol: string };
export type ShopShelf = { countries: ShopCountry[]; services: ShopShelfService[]; banner: string; rates: { text: string; href: string } };

const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/// "75,460 NGN" or "49.00 USD".
export function moneyText(m: ShopMoney | null): string | null {
  if (!m) return null;
  if (m.currency === "USD") return `${m.amount.toFixed(2)} USD`;
  return `${num.format(m.amount)} ${m.currency}`;
}

export type ShelfCard = {
  key: string; title: string; youGet: string; deliveryTime: string;
  priceText: string; sampleText: string | null; rateLine: string | null;
  action: { label: string; href: string } | null;
};

export function shelfCards(shelf: Pick<ShopShelf, "services">): ShelfCard[] {
  return shelf.services.map((s) => {
    const open = s.orderable && s.price !== null;
    const sample = moneyText(s.samplePrice);
    return {
      key: s.key, title: s.title, youGet: s.youGet, deliveryTime: s.deliveryTime,
      priceText: open ? moneyText(s.price)! : SHOP_COPY.priceLater,
      sampleText: open && sample && s.pay === "escrow" ? `Sample ${sample}` : null,
      rateLine: open ? (s.price?.rateLine ?? s.price?.note ?? null) : null,
      action: open ? { label: SHOP_COPY.order, href: `/shop/order/${encodeURIComponent(s.key)}` } : null,
    };
  });
}
