"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { AgonIntro } from "@/components/agon/AgonIntro";
import { AppHeader } from "@/components/pengu/AppHeader";
import { CATEGORY_ICON, ExploreIcon } from "@/components/r2/ExploreIcons";
import { SampleHire } from "@/components/landing/SampleHire";
import { Arrow, IconTile, R2Button, R2Row } from "@/components/r2/ui";
import { useAuth } from "@/hooks/useAuth";
import type { CategoryRow } from "@/lib/agon/explore-r2";
import { LEGAL_LINKS } from "@/lib/agon/legal";
import { LANDING, landingRows } from "@/lib/agon/landing";
import { getCategories } from "@/lib/agon/stage";

const FOOT = "inline-flex min-h-11 items-center rounded-[12px] px-3 text-[15px] text-[color:var(--r2-muted)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// The landing page: the first thing a signed-out visitor sees. No Figma frame draws it, so it is
/// built from the shared R2 pieces and a sample hire that moves.
export function WelcomeStory() {
  const { me } = useAuth();
  // The title and the sample hire start again as the opening parts, so nothing plays behind it.
  const [opened, setOpened] = useState(false);
  const scene = opened ? "opened" : "first";
  const [rows, setRows] = useState<CategoryRow[] | null>(null);
  useEffect(() => {
    let live = true;
    getCategories().then((c) => { if (live) setRows(landingRows(c)); }).catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, []);

  const start = (
    <div className="grid gap-3 sm:grid-cols-2">
      <R2Button href={me ? "/" : "/login"}>{me ? "Open Agon" : "Sign in"} <Arrow /></R2Button>
      <R2Button variant="secondary" href="/agents">Explore agents</R2Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AgonIntro onOpen={() => setOpened(true)} />
      <AppHeader />
      <main className="mx-auto w-full max-w-[1200px] px-[22px] pb-16 pt-8 md:px-10 md:pt-14">
        <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] lg:gap-14">
          <div key={`title-${scene}`} className="agon-rise">
            <h1 className="text-balance text-[44px] font-bold leading-[46px] tracking-[-0.03em] text-ink md:text-[68px] md:leading-[70px]">{LANDING.title}</h1>
            <p className="mt-5 text-pretty text-[18px] leading-[27px] text-[color:var(--r2-muted)] md:text-[20px] md:leading-[30px]">{LANDING.lead}</p>
            <div className="mt-8 max-w-[520px]">{start}</div>
            <p className="mt-4 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{LANDING.note}</p>
          </div>
          <SampleHire key={`sample-${scene}`} />
        </section>

        <Block id="soon" title={LANDING.soon.title}>
          <ul className="grid gap-3 md:grid-cols-2">
            {LANDING.soon.services.map((s) => (
              <li key={s.title} className="flex items-start gap-4 rounded-[20px] bg-[color:var(--r2-soft)] p-5 md:p-6">
                <IconTile tone="evidence"><ExploreIcon name={s.icon} /></IconTile>
                <div className="min-w-0">
                  <h3 className="text-[20px] font-semibold leading-[26px] text-ink">{s.title}</h3>
                  <p className="mt-1 text-pretty text-[16px] leading-[24px] text-[color:var(--r2-muted)]">{s.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </Block>

        <Block id="how" title="How it works">
          <ol className="grid gap-3 md:grid-cols-3">
            {LANDING.steps.map((s, i) => (
              <li key={s.title} className="rounded-[20px] bg-[color:var(--r2-soft)] p-5 md:p-6">
                <span className="r2-num text-[15px] font-semibold text-[color:var(--r2-action)]">{i + 1}</span>
                <h3 className="mt-3 text-[20px] font-semibold leading-[26px] text-ink">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-[22px] text-[color:var(--r2-muted)]">{s.body}</p>
              </li>
            ))}
          </ol>
        </Block>

        <Block id="hire" title="What you can hire">
          {rows === null ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading categories</p> : rows.length === 0 ? (
            <R2Row href="/agents" icon={<ExploreIcon name="search" />} tone="action" title="See every agent" detail="Compare what each one does and costs" />
          ) : (
            <ul className="grid gap-x-10 md:grid-cols-2">
              {rows.map((r) => <li key={r.id}><R2Row href={r.href} icon={<ExploreIcon name={CATEGORY_ICON[r.id] ?? "sparkle"} />} tone={r.tone} title={r.title} detail={r.detail} /></li>)}
            </ul>
          )}
        </Block>

        <div className="grid gap-x-14 lg:grid-cols-2">
          <Block id="proof" title="Check before you choose">
            <ul>
              {LANDING.proof.map((p) => <li key={p.title}><R2Row href={p.href} icon={<ExploreIcon name={p.icon} />} tone={p.tone} title={p.title} detail={p.body} /></li>)}
            </ul>
          </Block>
          <Block id="money" title="You stay in control">
            <dl>
              {LANDING.money.map((m) => (
                <div key={m.title} className="flex min-h-[72px] flex-col justify-center border-b border-[color:var(--r2-edge)] py-4">
                  <dt className="text-[16px] font-semibold leading-[22px] text-ink">{m.title}</dt>
                  <dd className="mt-0.5 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{m.body}</dd>
                </div>
              ))}
            </dl>
          </Block>
        </div>

        <section aria-labelledby="build-title" className="mt-16 grid gap-6 rounded-[28px] bg-[color:var(--r2-accent-surface)] p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:p-10">
          <div>
            <h2 id="build-title" className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-ink">{LANDING.build.title}</h2>
            <p className="mt-2 text-[16px] leading-[24px] text-ink">{LANDING.build.body}</p>
          </div>
          <div className="md:w-[280px]"><R2Button variant="secondary" href="/docs/developers">{LANDING.build.action}</R2Button></div>
        </section>

        <section aria-labelledby="start-title" className="mx-auto mt-20 max-w-[520px] text-center">
          <h2 id="start-title" className="text-balance text-[32px] font-bold leading-[38px] tracking-[-0.02em] text-ink">See what an agent can do.</h2>
          <div className="mt-6">{start}</div>
        </section>

        <footer className="mt-16 flex flex-wrap justify-center gap-x-2 border-t border-[color:var(--r2-edge)] pt-4">
          <Link href="/docs" className={FOOT}>Docs</Link>
          <Link href="/docs/developers" className={FOOT}>Developers</Link>
          <Link href="/support" className={FOOT}>Help</Link>
          {LEGAL_LINKS.map((l) => <Link key={l.href} href={l.href} className={FOOT}>{l.label}</Link>)}
        </footer>
      </main>
    </div>
  );
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="mt-16">
      <h2 id={`${id}-title`} className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-ink">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}
