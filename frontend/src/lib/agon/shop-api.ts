import { agonCall } from "./stage";
import type { ShopMe } from "./shop-balance.ts";
import type { ShopOrderView } from "./shop-job.ts";
import type { ShopShelf } from "./shop-shelf.ts";

/// The shop's calls to /agon/shop. Errors arrive as StageApiError with the server's sentence.
export const getShelf = (country: string | null) => agonCall<ShopShelf>(`/agon/shop/shelf${country ? `?country=${encodeURIComponent(country)}` : ""}`);
export const getMe = () => agonCall<ShopMe>("/agon/shop/me");
export const startShop = (country: string) => agonCall<ShopMe & { grant: { sent: boolean; message: string | null } }>("/agon/shop/start", { body: { country } });
export const setCountry = (code: string) => agonCall<ShopMe>("/agon/shop/country", { body: { code } });
export const addTestMoney = () => agonCall<ShopMe & { sent: boolean }>("/agon/shop/test-money", { method: "POST", body: {} });
export const listOrders = () => agonCall<{ orders: ShopOrderView[] }>("/agon/shop/orders");
export const getOrder = (id: string) => agonCall<{ order: ShopOrderView }>(`/agon/shop/orders/${encodeURIComponent(id)}`);
export const placeOrder = (service: string, brief: Record<string, unknown>) => agonCall<{ order: ShopOrderView }>("/agon/shop/orders", { body: { service, brief }, timeoutMs: 60_000 });
export const holdOrder = (id: string, choice: string) => agonCall<{ order: ShopOrderView }>(`/agon/shop/orders/${encodeURIComponent(id)}/hold`, { body: { choice }, timeoutMs: 300_000 });
export const acceptOrder = (id: string) => agonCall<{ order: ShopOrderView }>(`/agon/shop/orders/${encodeURIComponent(id)}/accept`, { body: {}, timeoutMs: 180_000 });
export const changeOrder = (id: string, note: string) => agonCall<{ order: ShopOrderView }>(`/agon/shop/orders/${encodeURIComponent(id)}/change`, { body: { note } });
export const rejectOrder = (id: string, reason: string) => agonCall<{ order: ShopOrderView }>(`/agon/shop/orders/${encodeURIComponent(id)}/reject`, { body: { reason }, timeoutMs: 180_000 });
