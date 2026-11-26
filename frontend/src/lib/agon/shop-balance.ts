import { SHOP_COPY } from "./shop-copy.ts";
import { moneyText, type ShopMoney } from "./shop-shelf.ts";

/// What GET /agon/shop/me returns.
export type ShopMe = { account: boolean; country: string | null; balance: ShopMoney | null; banner: string };

export type BalanceView = { needsCountry: boolean; balanceText: string; detail: string | null; banner: string };

export function balanceView(me: ShopMe): BalanceView {
  return {
    needsCountry: !me.account || !me.country,
    balanceText: moneyText(me.balance) ?? "Not available right now",
    detail: me.balance ? (me.balance.rateLine ?? me.balance.note ?? null) : null,
    banner: SHOP_COPY.banner,
  };
}
