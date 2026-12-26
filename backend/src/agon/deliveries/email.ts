import { codeBox, ctaButton, para, shell, starLinks, type EmailTone } from "../../email/templates.ts";
import { ratableJobOf } from "../channels/telegram/rate-tap.ts";
import { rateHref } from "./rate-links.ts";
import type { DeliveryMessage, DeliveryOutcome } from "./summary.ts";

const FOOTER = "You get this email because you hired an agent on Agon.";

/// The code that confirms an email added for deliveries.
export function deliveryCodeEmail(code: string): { subject: string; text: string; html: string } {
  const lead = "Enter this code on Agon to send your finished hires to this email. It works for 10 minutes.";
  const foot = "If you did not ask for this, ignore this email. Nothing changes until the code is entered.";
  return {
    subject: `Your Agon code: ${code}`,
    text: `${lead}\n\n${code}\n\n${foot}`,
    html: shell({ preheader: `Your Agon code: ${code}`, status: "Deliveries", heading: "Confirm this email", bodyHtml: `${para(lead)}${codeBox(code)}`, footer: foot }),
  };
}

/// The word above the title: how the job ended, or an alert from a watch. Same colours as the bell.
const STATUS: Record<DeliveryOutcome, { status: string; tone: EmailTone }> = {
  answered: { status: "Answer ready", tone: "ok" },
  watching: { status: "Watching", tone: "evidence" },
  refunded: { status: "Refunded", tone: "ok" },
  not_charged: { status: "Not charged", tone: "waiting" },
  not_delivered: { status: "Agon is checking", tone: "error" },
};
const ALERT: { status: string; tone: EmailTone } = { status: "Update", tone: "waiting" };
const RATE = "Rate this job. Pick the stars, then save on the page.";

/// A delivery as an email: the title as subject and heading, the summary, and one button to open it,
/// in the shared Agon email shell. A delivered job also carries five star links to rate it.
export function deliveryEmail(m: DeliveryMessage & { eventKey?: string }): { subject: string; text: string; html: string } {
  const rate = Boolean(m.eventKey && ratableJobOf(m.eventKey));
  const text = `${m.title}\n\n${m.body}\n\n${rate ? `Rate this job: ${rateHref(m.href)}\n` : ""}Open it on Agon: ${m.href}\n\n${FOOTER}`;
  const html = shell({
    preheader: m.body.slice(0, 140),
    ...(m.outcome ? STATUS[m.outcome] : ALERT),
    heading: m.title,
    bodyHtml: `${para(m.body)}${ctaButton("Open it on Agon", m.href)}${rate ? `${para(RATE, 24, true)}${starLinks((n) => rateHref(m.href, n))}` : ""}`,
    footer: FOOTER,
  });
  return { subject: m.title, text, html };
}
