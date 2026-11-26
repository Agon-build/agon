"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { AppHeader } from "@/components/pengu/AppHeader";
import { MicroLabel } from "@/components/redesign/MicroLabel";
import { SHOP_COPY } from "@/lib/agon/shop-copy";

/// The frame of every shop page: the test money band, the page, and the shop footer line.
export function ShopShell({ eyebrow, title, lead, money = true, children }: { eyebrow?: string; title: string; lead?: string; money?: boolean; children: ReactNode }) {
  return (
    <>
      <AppHeader />
      {money ? (
        <div role="note" className="border-b border-[color:var(--hairline)] bg-canvas-2">
          <p className="mx-auto max-w-[1120px] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[color:var(--warn)] sm:px-6">{SHOP_COPY.banner}</p>
        </div>
      ) : null}
      <main className="mx-auto max-w-[1120px] px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
        {eyebrow ? <MicroLabel>{eyebrow}</MicroLabel> : null}
        <h1 className="mt-3 text-[32px] font-semibold uppercase leading-[1.05] tracking-[-0.03em] text-ink sm:text-[44px]">{title}</h1>
        {lead ? <p className="mt-3 max-w-[640px] text-[16px] text-ink-2">{lead}</p> : null}
        <div className="mt-8">{children}</div>
      </main>
      <footer className="border-t border-[color:var(--hairline)]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3 px-4 py-6 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-3 sm:px-6">
          <span>
            <Link className="underline-offset-4 hover:underline" href="/shop/balance">{SHOP_COPY.balance}</Link>
            <span aria-hidden> · </span>
            <Link className="underline-offset-4 hover:underline" href="/developers">{SHOP_COPY.developers}</Link>
          </span>
          <a className="underline-offset-4 hover:underline" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">{SHOP_COPY.ratesBy}</a>
        </div>
      </footer>
    </>
  );
}

export function ShopNote({ tone = "ink", children }: { tone?: "ink" | "ok" | "warn" | "err"; children: ReactNode }) {
  const color = tone === "ok" ? "bg-[color:var(--ok)]" : tone === "warn" ? "bg-[color:var(--warn)]" : tone === "err" ? "bg-[color:var(--err)]" : "bg-ink-3";
  return (
    <p className="flex items-start gap-2 text-[14px] text-ink-2" role={tone === "err" ? "alert" : undefined}>
      <span aria-hidden className={`mt-[7px] inline-block h-1.5 w-1.5 shrink-0 ${color}`} />
      <span>{children}</span>
    </p>
  );
}
