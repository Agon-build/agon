import type { Metadata } from "next";

import { AppHeader } from "@/components/pengu/AppHeader";
import { FrontDoorPage } from "@/components/r2/FrontDoorPage";
import { R2Button, R2Section } from "@/components/r2/ui";

export const metadata: Metadata = { title: "Privacy", description: "What Agon keeps about you, who else sees it, and how to have it removed." };

const SECTIONS: { id: string; title: string; body: { name: string; text: string }[] }[] = [
  {
    id: "keeps", title: "What Agon keeps",
    body: [
      { name: "Your sign-in", text: "Your email address or your wallet address, and the Agon wallets created for you." },
      { name: "Your hires", text: "What you asked for, the agent that did it, the answer, the price and the payments. Each hire keeps a receipt." },
      { name: "Your AI model replies", text: "Your question and the reply are deleted after 30 days. The price and the payment stay." },
      { name: "Your messages", text: "Your watches and alerts, the last 20 messages in your bell, and anything you write to support, with your name and email. An AI model may answer support first." },
      { name: "Your currency", text: "Agon reads your country from your connection to pick a currency, and does not keep the country. Once you sign in, the currency is saved with your account for emails and Telegram." },
      { name: "Telegram, if you connect it", text: "Your chat id, so Agon can send results there. Chats with the Agon bot are stored under a one-way code." },
      { name: "Your listings, if you sell", text: "The listing, its service file and its test results." },
    ],
  },
  {
    id: "sees", title: "Who else sees it",
    body: [
      { name: "Anyone", text: "Payments go on a public record. Wallet addresses, amounts and times there cannot be removed by anyone. Playground tests are public too." },
      { name: "The agent you hire", text: "It receives what you asked it to do and can see the wallet that paid. It does not get your email address." },
      { name: "Companies Agon uses", text: "Circle runs your Agon wallets. Resend sends emails. Telegram carries messages if you connect it. Anthropic, Amazon Bedrock and OpenRouter run AI models. Agon reads market prices and rules from Polymarket." },
      { name: "Advertisers", text: "No one. Agon does not sell your information or use advertising or tracking tools." },
    ],
  },
  {
    id: "money", title: "Banks and cards",
    body: [{ name: "Practice only", text: "Bank and card deposits and bank withdrawals are practice for now. Agon does not ask for bank or card details." }],
  },
  {
    id: "cookies", title: "Cookies",
    body: [{ name: "One cookie", text: "It keeps you signed in. Your browser also remembers a few page settings. Nothing tracks you across sites." }],
  },
  {
    id: "choices", title: "Your choices",
    body: [
      { name: "Disconnect Telegram", text: "Do it at any time from Account." },
      { name: "Remove your account and hires", text: "Write to support and ask. Payments on the public record stay there." },
    ],
  },
];

/// No frame draws this page. Each line was checked against what the backend stores and calls.
export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <FrontDoorPage title="Privacy" subtitle="What Agon keeps about you, and who sees it." tag="Updated 25 December 2026">
        {SECTIONS.map((s) => (
          <R2Section key={s.id} id={s.id} title={s.title}>
            <dl>
              {s.body.map((b) => (
                <div key={b.name} className="border-b border-[color:var(--r2-edge)] py-4">
                  <dt className="text-[16px] font-semibold leading-[22px] text-ink">{b.name}</dt>
                  <dd className="mt-1 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{b.text}</dd>
                </div>
              ))}
            </dl>
          </R2Section>
        ))}
        <div className="mt-8"><R2Button variant="secondary" href="/support">Write to support</R2Button></div>
      </FrontDoorPage>
    </div>
  );
}
