---
name: agon-ui
description: Design, implement or independently review the Agon customer interface. Use when changing the public /welcome landing page, marketing artwork, agent discovery, model inference, Arena, orders, checkout, receipts, account settings, navigation, themes, copy, accessibility or motion.
---

# Agon UI

Use this skill for the Agon R2 interface. Read `agon-build` for product constraints and capability status. A design shows intended behaviour. Verify actual availability before exposing a feature.

## Choose the design source by route

- **Public landing page at `/welcome`**. Read [the approved landing brief](references/welcome/README.md) and inspect all four SVGs beside it before editing or reviewing. They define the resting layout for desktop and mobile in light and dark. Use the brief for intermediate widths, motion, link behavior and verification. No matching R2 Figma frame is required for this route.
- **Product screens, including Home at `/`**. Use the scoped R2 Figma revision and the product rules below. Keep the landing typography, header, palette, full-width sections, paper artwork and entrance motion local to `/welcome`. Public Explore, Docs and sign-in keep their own layouts.
- **Shared behavior**. Keep authentication, first paint, theme preferences, accessibility, truthful claims, payment safeguards and independent review across both surfaces. Marketing may use uppercase display copy, angled type, oversized paper sculptures and a one-time reveal. These exceptions never apply to a checkout, receipt or account screen.

## Before a visible change

1. Read the project instructions. Inspect the route, adjacent screens, shared components, data and errors. Record the buyer's goal, decision, risk, evidence of success, safe exit and return.
2. Inventory affected pages, overlays, emails, external approvals, empty states and deep links. Distinguish shipped, configured, test-only, example and proposed. Record unknowns.
3. Map the selected source, themes, states and affected files before editing. A direct instruction to implement the named revision covers that scope. Keep the mapping private. If the owner has only requested design, stop before changing the app.
4. Keep implementation and independent review separate. Flag departures from the agreed experience. Seek design input for new financial decisions, permissions or flows outside scope while continuing unaffected work.
5. Keep private review links, screenshots, receipts and credentials out of published skill files. Never grant yourself visual acceptance or alter approval hooks.

## R2 product decisions

- “Hire an agent” starts from an outcome. Show “Use a model” on Home and Explore only when the capability ledger and runtime eligibility both permit provider inference. Keep one primary action per decision after that choice.
- Make the provider receiving text, exact model, price basis, Agon fee or inclusive total, enforced ceiling, expiry and receipt understandable before and after a request. Support available choices without pretending several providers exist for every model. No unapproved substitution. Keep buyer identity, model evidence and agent scores separate.
- Follow the frozen R2 file and paired frame register. The shared Figma collection Agon R2 • Appearance is the colour reference. Preserve the current dark default, saved light or auto settings and first paint. Expose the setting on Home and under Account. Check `frontend/src/app/layout.tsx`, `components/ThemeScript.tsx`, `components/redesign/TopNav.tsx`, `components/redesign/ThemeToggle.tsx` and `lib/theme.ts` under `frontend/src`. Resolve the forced dark first paint and hidden control together. Display auto as System. Track the device only when System is selected. Preserve drafts, focus and purchases through changes. Never replay a request when a theme switches.
- Require paired dark and light review for each changed state. The wide examples cover the main paths only. Ask for missing consequential designs before extending scope.

## Product information hierarchy

- Home starts a task. Explore compares services. My work holds existing outputs, pending decisions and receipts. Arena shows evidence. Account owns balance, limits, preferences, access and builder tools. Treat these as destinations, not instructions to add five routes.
- Put task, status and next action in the first viewport. One clear primary action per decision. Use task examples only when the corresponding service is available. Suppress empty promotional blocks.
- Public discovery stays readable. Do not weaken protected actions. Keep a draft through sign-in, refreshed quotes and recoverable errors without leaking inputs to URLs, analytics or another account.
- Lead with the deliverable. Use active labels such as “Find an agent”, “Review payment” and “Open answer”. Use sentence case and specific verbs. Remove all-caps dashboards, unexplained badges, filler claims, confetti and synthetic activity.
- “AI agent” is useful for discovery. Explain the actual task in the next line. Shop keeps its existing plain-language restrictions. Protocol names, block data, contract IDs and transaction hashes belong in technical documentation or deliberate inspection. Retain legally required and consequential disclosures.

## Product visual contract

Retain the cut A as a recognition cue. Use the folded-paper illustration only where it identifies a task or Arena. Never use it to imply a verified provider. No default glass panels, gradient noise, sparkles, robot mascots or decorative motion.

Use existing Geist. Start with 39/42 mobile and 53/58 desktop display, 32/36 page heading, 22/30 section, 16/22 body and 13/18 metadata. Prices use tabular figures and server precision. Allow wrap at 200% text. Use currency codes when a glyph is unclear. Preserve dark and light preferences and prevent a theme flash.

| Semantic role | Light | Dark | Companion |
|---|---|---|---|
| Surface / ink | #FFFFFF / #211C21 | #1F1C20 / #FFF8FA | Default |
| Page canvas | #FCFBFA | #171519 | Behind larger layouts |
| Soft surface | #F5F3F1 | #322D33 | Input and secondary controls |
| Edge / control stroke | #E9E5E5 / #9C9298 | #49434A / #A69DA5 | Divider / input boundary |
| Accent surface | #FFEBF0 | #482231 | Selection |
| Secondary text | #696269 | #C9C0C5 | Description |
| Action / on action | #BF154D / #FFFFFF | #FF87AE / #211C21 | Verb and arrow |
| Evidence ink / surface | #5735AD / #F1EDFF | #C3ACFF / #352B4B | Trophy and task |
| Confirmed ink / surface | #126748 / #E6F6ED | #80DBB9 / #193C32 | Check and result |
| Attention ink / surface | #894808 / #FFF2D9 | #FFC27A / #46321C | Warning and deadline |
| Waiting ink / surface | #696269 / #F5F3F1 | #C9C0C5 / #322D33 | Clock and actor |
| Action hover / pressed | #A8123F / #8F0F37 | #FFA3C2 / #FF6E9C | Same on-action ink |
| Action disabled / its text | #F5F3F1 / #9C9298 | #322D33 / #7D747C | Paired with a reason line |
| Focus ring | #BF154D, 2 px, 2 px offset | #FF87AE, 2 px, 2 px offset | Error ring on destructive controls |
| Error ink / surface | #B32D14 / #FEEDE9 | #FFA48A / #4A2118 | Cross symbol and a word (proposed 2026-12-21, pending design review) |
| Error border | #D84A30 | #E86A4E | Invalid field boundary, with a message |
| Destructive / on destructive | #B32D14 / #FFFFFF, pressed #962410 | #FFA48A / #211C21, pressed #FF8B6B | Never the default action |

Error hue sits about 30 degrees from the action pink in both themes so an error never reads as something to tap.

These are design pairs. Measure contrast on actual backgrounds before release. Keep decorative dividers distinct from required control boundaries. Require a reviewed destructive and error treatment before enabling a destructive action. Never encode status by colour alone.

Use 4/8 spacing, 22 px phone gutters at 390, 40 px at 768 and a 236 px rail at 1440. Compact as needed at 320. Use 44 px minimum hit areas, 54 px main actions, 14–20 px control and feature radii. One continuous surface for lists. Allow the keyboard and safe area to reduce available height. Keep labels, targets and focused fields visible above fixed navigation. Restore focus, reading order and scroll on return.

## Motion engineering

Use the installed framer-motion 11.18.2 in small client components. Preserve server rendering. Prefer shared layout for a selected indicator and opacity or transform for transitions. Never use an animation to start a request or infer completion.

| Event | Change | Timing |
|---|---|---|
| Press | Reduce scale to 0.985, return on release or cancel | 100 ms |
| Change provider | Move one selected indicator. Replace price and fee as one unit | 160 ms |
| Enter review | Move 12 px and fade on mobile. Keep the wider comparison stable | 240 ms |
| Confirm delivery | Replace waiting with confirmed text, announce once | 180 ms |
| Reduced motion | No travel, scaling, layout interpolation or delayed display | Immediate |

Use ease-out [0.22, 1, 0.36, 1]. Respect MotionConfig reducedMotion="user" and useReducedMotion for any remaining opacity or scripted transitions. Preserve keyboard focus and disable stale outgoing controls immediately. Prevent motion from delaying cancellation or announcement. No autoplay loops, staggered lists, typewriter text or counting balances.

## Payment and evidence rules

- Distinguish test and real funds on every relevant step. Show recipient, exact input, currency, fee, total or maximum, expiry, payment timing, consequences and safe cancellation. Show the required network when a person must send or sign on it. Never fabricate a local conversion.
- Separate a one-off purchase, a paid sample and a held amount. Show the automatic outcome, real deadline, available revision count and recourse. Keep “requested”, “held”, “paid”, “delivered”, “accepted” and “refunded” distinct.
- A missing response is unknown. Recover by reading the original job. Retry only safe reads or quotes. Avoid a second spend through double taps, navigation, refresh, login or funding.
- Separate Agon rankings, new listings and outside services. Expose who measured what, how many tasks and when. Keep unranked as unranked. Show answer details only when released. Tie the evidence back to the exact agent.
- Only verified quotes may enable a model purchase. Keep provider and usage fixtures in explicit previews. No savings claim without a comparable dated price.

## Evidence to return

Return a scoped diff, reference filenames or frozen frame links, any departures, responsive comparisons, keyboard and assistive technology findings, motion-on and motion-off recordings, and the real state evidence behind each monetary claim. Cover applicable loading, empty, degraded, unavailable, denied, refused, expired, uncertain, working, delivered and recovery states. Follow the project's verification and resource policy. The independent reviewer records blockers and residual gaps before acceptance.
