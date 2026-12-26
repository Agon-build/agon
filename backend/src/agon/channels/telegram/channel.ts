import type { Hono } from "hono";
import type { Address } from "viem";

import type { StageServices } from "../../stage/services.ts";
import { hashChatUser, operatorOwnerRef, telegramOwnerRef, type TelegramSettings } from "../../stage/settings.ts";
import { budgetWalletRef } from "../../payments/budget-wallets.ts";
import type { RateOutcome } from "../../ratings/service.ts";
import { RATE_TAP, rateReply } from "./rate-tap.ts";
import { handleChatMessage, type ConversationDeps } from "../chat/conversation.ts";
import { createRateLimiter } from "../../stage/rate-limit.ts";
import type { ChatIntent } from "../chat/intents.ts";
import type { ChannelStore } from "../types.ts";
import { createTelegramApi, type TelegramApi } from "./api.ts";
import { createTelegramWebhook } from "./webhook.ts";
import type { MoneyFor } from "../../deliveries/message-currency.ts";
import { LINK_START } from "../../deliveries/telegram-link.ts";

export function createTelegramChannel(deps: {
  telegram: TelegramSettings;
  pepper: string;
  services: StageServices;
  /** The aggregator and the Arc mainnet wallet, when routing is on. */
  router?: ConversationDeps["router"];
  outside?: StageServices;
  channels: ChannelStore;
  classify: (text: string) => Promise<ChatIntent>;
  off: () => boolean;
  fetchImpl?: typeof fetch;
  defer?: (fn: () => Promise<void>) => void;
  log?: (m: string) => void;
  now?: () => Date;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Links this chat to the Agon account that made the code (Account, Connect Telegram); that account, or null. */
  linkDelivery?: (code: string, chatId: string) => Promise<string | null>;
  /** Rates a delivered job from the stars under its delivery message. */
  rate?: (jobId: string, stars: number, raterRefs: string[]) => Promise<RateOutcome>;
  /** The Agon account this chat is linked to for deliveries, if any. */
  operatorOfChat?: (chatId: string) => Promise<string | null>;
  /** Money in the currency of the account this chat is linked to; dollars when it is linked to none. */
  moneyFor?: MoneyFor;
}): { routes: Hono; api: TelegramApi } {
  const now = deps.now ?? (() => new Date());
  const perUser = createRateLimiter({ limit: 20, windowMs: 60_000 });
  const api = createTelegramApi({ token: deps.telegram.botToken, fetchImpl: deps.fetchImpl, log: deps.log });
  const routes = createTelegramWebhook({
    secret: deps.telegram.webhookSecret,
    claimUpdate: (updateId) => deps.channels.claimUpdate("telegram", updateId, now()),
    defer: deps.defer,
    log: deps.log,
    onUpdate: async (u) => {
      if (u.callbackId) await api.answerTap(u.callbackId);
      const tap = u.kind === "tap" && deps.rate ? RATE_TAP.exec(u.text) : null;
      if (tap) {
        // The chat's own wallet, and the web account it is linked to: either may have paid.
        const operator = deps.operatorOfChat ? await deps.operatorOfChat(String(u.chatId)) : null;
        const refs = [budgetWalletRef(telegramOwnerRef(hashChatUser(deps.pepper, "telegram", u.userId))), ...(operator ? [budgetWalletRef(operatorOwnerRef(operator))] : [])];
        await api.send(u.chatId, { text: rateReply(await deps.rate!(tap[1]!.toLowerCase(), Number(tap[2]), refs)) });
        return;
      }
      const link = u.kind === "start" && deps.linkDelivery ? LINK_START.exec(u.text) : null;
      if (link) {
        const operator = await deps.linkDelivery!(link[1]!, String(u.chatId));
        // The code proves the web account and this sender proves the Telegram
        // user, so this is where the chat's approvals get their account (audit B2).
        if (operator) await deps.channels.bindOperator("telegram", hashChatUser(deps.pepper, "telegram", u.userId), operator as Address, now());
        const linked = operator !== null;
        await api.send(u.chatId, {
          text: linked
            ? "Connected. Agon will send your finished jobs and watch alerts here."
            : "That link has expired or was already used. Open Account on agon.surf and tap Connect Telegram again.",
        });
        return;
      }
      await handleChatMessage(
        {
          services: deps.services, channels: deps.channels, channel: "telegram", ownerRefOf: telegramOwnerRef, pepper: deps.pepper,
          classify: deps.classify, off: deps.off, now, pollMs: deps.pollMs, sleep: deps.sleep, limit: (userHash) => perUser(userHash),
          ...(deps.router ? { router: deps.router } : {}), ...(deps.outside ? { outside: deps.outside } : {}),
          ...(deps.moneyFor && deps.operatorOfChat ? { cash: async () => deps.moneyFor!(await deps.operatorOfChat!(String(u.chatId)).catch(() => null)) } : {}),
          reply: { send: (r) => api.send(u.chatId, r), edit: (id, r) => api.edit(u.chatId, id, r) },
        },
        { userId: u.userId, kind: u.kind, text: u.text },
      );
    },
  });
  return { routes, api };
}
