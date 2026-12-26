import { ctaButton, para, shell } from "../../email/templates.ts";
import { supportLinkKey } from "../../support/link.ts";
import { deliveryEmail } from "./email.ts";
import { bellDelivery } from "./rate-links.ts";
import type { DeliveryMessage } from "./summary.ts";

type QueuedMessage = DeliveryMessage & { eventKey?: string };
const SUPPORT_EVENT = /^support:([0-9a-f-]{36}):[0-9a-f-]{36}$/i;
const SUPPORT_FOOTER = "You get this email because you wrote to Agon support.";
const ANSWER_HERE = "To answer, open the conversation. Replies to this email are not read.";

/// The email for a queued message: a support reply, or a finished job or alert.
export function messageEmail(m: QueuedMessage, secret: string): { subject: string; text: string; html: string } {
  const ticketId = m.eventKey ? SUPPORT_EVENT.exec(m.eventKey)?.[1] : undefined;
  if (!ticketId) return deliveryEmail(m);
  // The key is added only here, after the "#", so it is not stored and does not reach server logs.
  const link = `${m.href}#key=${supportLinkKey(secret, ticketId)}`;
  const paragraphs = m.body.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  return {
    subject: m.title,
    text: `${m.title}\n\n${m.body}\n\n${ANSWER_HERE}\n${link}\n\n${SUPPORT_FOOTER}`,
    html: shell({
      preheader: m.body.slice(0, 140), status: "Support", tone: "evidence", heading: m.title,
      bodyHtml: `${paragraphs.map((p) => para(p)).join("")}${para(ANSWER_HERE, 20, true)}${ctaButton("Open the conversation", link)}`,
      footer: SUPPORT_FOOTER,
    }),
  };
}

/// The bell notice for a queued message.
export function bellNotice(m: QueuedMessage) {
  const b = bellDelivery(m);
  return {
    kind: m.eventKey && SUPPORT_EVENT.test(m.eventKey) ? ("agon_support" as const) : ("agon_delivery" as const),
    title: b.title.slice(0, 180), body: b.body, href: b.href, context: m.outcome ? { outcome: m.outcome } : undefined,
  };
}
