import Link from "next/link";

import { LANDING, LANDING_NAV } from "@/lib/agon/landing";
import { LEGAL_LINKS } from "@/lib/agon/legal";

import { campaign } from "./fonts";
import { HeroMotion } from "./HeroMotion";
import css from "./landing.module.css";
import { LandingHeader } from "./LandingHeader";
import { Go, Label, LandingLogo } from "./parts";
import { Reveal } from "./Reveal";
import { SampleReceipt } from "./SampleReceipt";

/// The landing page: the first thing a signed-out visitor sees. It follows the four approved boards
/// in .agents/skills/agon-ui/references/welcome (owner, 2026-12-28). The words are in
/// lib/agon/landing.ts and the paper shapes in public/landing.
export function WelcomeStory() {
  const { hero, how, arena, closing, build } = LANDING;
  return (
    <div data-landing className={`${css.root} ${campaign.variable}`}>
      {/* React sends a long page in a hidden part that a script puts in place. Without scripts, show it there. */}
      <noscript><style>{'div[hidden][id^="S:"]{display:block!important}'}</style></noscript>
      <LandingHeader />
      <main>
        <HeroMotion>
          <div className={css.heroBody}>
            <p className={css.heroLabel}><span aria-hidden className={css.seal} />{hero.label}<span aria-hidden className={css.seal} /></p>
            <h1 id="hero-title" className={css.heroTitle}>
              <span data-hero="line" className={css.heroLine}><span>{hero.title[0]}</span></span>{" "}
              <span className={css.ticket}><span data-hero="ticket"><span>{hero.title[1]}</span></span></span>
            </h1>
            <p className={css.lead}><span>{hero.copy[0]}</span> <span>{hero.copy[1]}</span> <span>{hero.copy[2]}</span></p>
            <div className={css.heroActions}>
              <Link href="/agents" className={`${css.pill} ${css.primary}`}>Explore agents <Go /></Link>
              <a href="#how" className={css.secondary}>How it works <Go down /></a>
            </div>
            <p className={css.heroNote}>{hero.note}</p>
          </div>
        </HeroMotion>

        {/* Links shared before 2026-12-28 may still name the older sections. */}
        <section id="how" aria-labelledby="how-title" className={css.how}>
          <span id="money" />
          <div className={css.frame}>
            <div className={css.howText}>
              <Label>{how.label}</Label>
              <h2 id="how-title" className={css.howTitle}><span>{how.title[0]}</span> <span>{how.title[1]}</span></h2>
              <ol className={css.steps}>
                {how.steps.map((s, i) => (
                  <li key={s.title}>
                    <span aria-hidden className={css.stepNumber}>{`0${i + 1}`}</span>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                  </li>
                ))}
              </ol>
            </div>
            <SampleReceipt />
          </div>
        </section>

        <section id="arena" aria-labelledby="arena-title" className={css.arena}>
          <span id="proof" />
          <div className={css.frame}>
            <Reveal kind="rosette" className={css.rosette}>
              <div data-piece aria-hidden className={css.rosettePiece}><span className={css.rosetteText}><span>Agent</span><span>Arena</span></span></div>
            </Reveal>
            <div className={css.arenaText}>
              <Label>{arena.label}</Label>
              <h2 id="arena-title" className={css.arenaTitle}><span>{arena.title[0]}</span> <span>{arena.title[1]}</span> <span>{arena.title[2]}</span></h2>
              <p className={css.arenaCopy}><span>{arena.copy[0]}</span> <span>{arena.copy[1]}</span></p>
              <Link href="/arena" className={`${css.pill} ${css.visit}`}>Visit Arena <Go /></Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="closing-title" className={css.closing}>
          <span id="hire" /><span id="soon" />
          <div aria-hidden className={css.art}><div className={css.closingFan} /><div className={css.closingHelix} /></div>
          <h2 id="closing-title" className={css.closingTitle}><span>{closing.title[0]}</span> <span>{closing.title[1]}</span></h2>
          <Link href="/agents" className={`${css.pill} ${css.closingPill}`}>Explore agents <Go /></Link>
          <p className={`${css.closingNote} ${css.wide}`}>{closing.note}</p>
          <p className={`${css.closingNote} ${css.narrow}`}>{hero.note}</p>
        </section>
      </main>

      <footer className={css.footer}>
        <div className={css.footerRow}>
          <Link href="/welcome" aria-label="Agon home" className={css.home}><LandingLogo /></Link>
          <p className={css.build}>{build.title} <Link href="/docs/developers">{build.action} <Go /></Link></p>
          <nav aria-label="Footer" className={css.footerNav}>
            {LANDING_NAV.slice(1).map((l) => (l.href.startsWith("#") ? <a key={l.href} href={l.href}>{l.label}</a> : <Link key={l.href} href={l.href}>{l.label}</Link>))}
          </nav>
        </div>
        <nav aria-label="Help and policies" className={css.utility}>
          <Link href="/support">Help</Link>
          {LEGAL_LINKS.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
        </nav>
      </footer>
    </div>
  );
}
