"use client";
import type { ReactNode } from "react";

import { AccountIcon } from "@/components/r2/AccountIcons";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { R2Row } from "@/components/r2/ui";
import type { MoneyMethod } from "@/lib/agon/add-funds";

const ICON: Record<MoneyMethod["id"], ReactNode> = { bank: <ExploreIcon name="briefcase" />, card: <AccountIcon name="receipt" />, crypto: <AccountIcon name="layers" /> };

/// The ways to add or take out money: bank and card first, then a crypto wallet as the optional way.
export function MoneyMethods({ label, methods, onPick }: { label: string; methods: MoneyMethod[]; onPick: (id: MoneyMethod["id"]) => void }) {
  const list = (name: string, of: MoneyMethod[]) => (
    <ul aria-label={name}>
      {of.map((m) => <li key={m.id}><R2Row onClick={m.ready ? () => onPick(m.id) : undefined} icon={ICON[m.id]} tone={!m.ready ? "waiting" : m.id === "crypto" ? "evidence" : "action"} title={m.title} detail={m.detail} /></li>)}
    </ul>
  );
  return (
    <div>
      {list(label, methods.filter((m) => m.id !== "crypto"))}
      <p className="mt-6 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Optional</p>
      {list(`${label}, optional`, methods.filter((m) => m.id === "crypto"))}
    </div>
  );
}
