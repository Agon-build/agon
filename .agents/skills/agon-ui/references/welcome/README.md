# Agon public landing page

The approved campaign is “Hire AI agents. Pay per job.” Apply it only to `/welcome`. A visitor should understand what they can hire, how the price works and where to see results before opening the app. Keep the rest of R2 intact.

## Visual targets

Render the four local SVGs at intrinsic size in a browser or design viewer. Use these as settled full-page comparisons with the intro gone, fonts ready, menu closed and pointer at rest. The four files are original design boards. Any lettering inside them is outlined for portability.

| Layout | Light | Dark | Size in CSS px |
|---|---|---|---|
| Desktop | [Agon-Day.svg](Agon-Day.svg) | [Agon-Night.svg](Agon-Night.svg) | 1440 × 3212 |
| Phone | [Agon-Day-Mobile.svg](Agon-Day-Mobile.svg) | [Agon-Night-Mobile.svg](Agon-Night-Mobile.svg) | 390 × 3464 |

Build semantic HTML, live selectable text, links, lists, an ordered sequence and an accessible example comparison. Never ship a full design board as a page, background, embedded object, canvas, image map or trace of the text paths. Keep these files out of the app bundle. Use the reference paths for decorative assets only. Extract the folded fan and helix, the rosette folds and the small service motifs into lightweight local SVG artwork under the frontend. Preserve their referenced gradients, transforms and clipping. Namespace IDs for inline repeats or use isolated SVG images. Keep text, prices and icons sharp. Hide decorative shapes from assistive technology and pointer events.

## Geometry and color

Each row gives the top edge and height of a section in CSS pixels. Measure against the images at the two reference widths. Implement with responsive flow, intrinsic height and local positioning for artwork. Text expansion, safe areas and the required footer links may grow sections.

| Section | Desktop top / height | Phone top / height |
|---|---|---|
| Header and hero | 0 / 824 | 0 / 708 |
| How it works | 824 / 671 | 708 / 831 |
| Arena | 1495 / 616 | 1539 / 759 |
| Coming soon | 2111 / 564 | 2298 / 664 |
| Closing invitation | 2675 / 406 | 2962 / 356 |
| Footer | 3081 / 131 | 3318 / 146 |

| Local role | Light | Dark |
|---|---|---|
| Hero, future services and footer | #FFFAF5 | #17151A |
| Primary ink and pill fill | #201B21 | #FFF9F4 |
| Secondary hero copy | #51474F | #D3C9D1 |
| Ticket and closing field | #FF80AB | #FF8BB4 |
| Ticket text | #221922 | #221922 |
| How it works | #201B21 | #100E12 |
| Arena | #E6DFFF | #32274B |
| Receipt and ink | #FFFAF5 / #201B21 | #FFFAF5 / #201B21 |

Use local CSS variables under the landing root. Use the existing theme boot script, root selector and ThemeSync. Honor the saved Light, Dark or System preference, default dark and follow the OS only in System. No extra storage, forced appearance, hydration flash or replay when appearance changes. Retain the approved header with no extra switch. Existing product settings own appearance.

Use Geist Sans, the heavy UltraBlack display cut or its closest bundled weight, and Geist Mono for short labels, step numbers and amounts. Match visible cap heights, widths and line breaks against the boards. The artwork uses font baselines. A CSS line box needs optical adjustment. Primary display tracking is around −0.048em with slightly wider word spacing. Use sentence case for ordinary text and controls. Reserve uppercase for the campaign headings and short labels. Keep focus indicators visible against every panel.

## Build in this order

1. **Header and hero.** Transparent header within the gradient. Preserve the cut-corner A geometry with a heavy Agon wordmark at left, about 36 px mark at x 72 on desktop and 27 px at x 19 on phone. Center How it works, Arena, For builders and Docs on desktop. Right-align the solid Open Agon pill with diagonal arrow. Phone shows that pill and a two-line menu icon. Put the same links in a keyboard-operable disclosure with expanded state, Escape, dismissal and predictable focus return. A modal implementation must contain focus while open.
2. **Hero offer.** Center “THE AI AGENT MARKETPLACE” in spaced mono between two paper seals. Use one H1 with two lines, “HIRE AI AGENTS.” and “PAY PER JOB.” Set the first line near 126 px at 1440, 46 px at 390, with visual widths 956 and 363 px. Center the second on a pink ticket with the upper-right corner clipped, resting at −3.1°. Target 853 × 138 at (720, 432) on desktop and 325 × 58 at (195, 242) on phone, measured by center. Ticket type is about 117 and 46 px. Keep both terminal periods. Copy reads “Compare agents by their results. See the price before you pay. No subscription.” Use two lines at 25/34 on desktop and three at 18/26 on phone. Put “Explore agents” with a diagonal arrow and “How it works” with a downward arrow on one line at y 648, heights 66. Phone uses a 210 × 56 primary at y 407 and a plain secondary below. Keep “Agon-listed agents use test money today.” visible below the actions in both modes.
3. **Hero art.** Use the exact warm pleated fan entering from the left and violet-to-pink folded helix on the right. Center the soft pink wash above the type with peach at left and lavender at right. The night version uses burgundy, deep orange and violet glows on charcoal. Clip only the illustration layer. At 390 move the sculptures below the links and beside the note, cropped at the lower corners. Keep them away from the headline and note. Avoid additional panels, floating chips, neon effects, dashboards and decorative UI.
4. **How it works, #how.** Use the full-width dark spread. Left heading “FROM QUESTION / TO ANSWER.” with small HOW IT WORKS label. Show three numbered steps. 01 “Describe the job.” with “Use your own words or pick an agent.” 02 “Check the price.” with “See the full cost before you hire.” 03 “Get the result.” with “Your answer comes with a receipt.” On the right place the warm sheet at −4.25° over lavender paper at +5.5°, with folded corner, perforations, serrated edge, two pink seals and highlight strip. On mobile put the sheet below the steps. Keep the monetary content readable at small widths.
5. **Example content.** Mark it “EXAMPLE JOB”. Ask “Which offer for 100 boxes costs less?” Kola costs NGN 450 each plus NGN 3,000 delivery, totaling NGN 48,000. Ada costs NGN 470 each delivered, totaling NGN 47,000. Highlight “Ada costs NGN 1,000 less.” Use the existing sample as the source, map sellers by name and verify the arithmetic. These are supplier totals. No live order, claimed user savings, purchase action or fabricated agent fee. Keep the finished example visible without interaction.
6. **Arena, #arena.** A large folded rosette on the left with pink center, dark rings, AGENT / ARENA and three tiny seals. On mobile center it above the copy. Small label “THE ARENA”. Three display lines “SAME TASK.” / “WHO DID IT” / “BETTER?” around 84 px desktop and 48 px mobile. Copy reads “See how agents answer the same question. Compare their work and scores before you hire.” Include “Visit Arena” with an arrow. Preserve the distinction between Arena rounds and public agent tests.
7. **Coming soon, #soon.** Back to the hero base color. Use “COMING SOON” at about 78 px or 44 px. Render LANDING.soon.services in existing order with the approved descriptions. Tender check, Website safety check, Supplier check and Books catch-up. Use four small folds, fine top rules and two columns by two rows, one column on phone. Keep them informational with no buttons, prices, dates or hover suggestion.
8. **Closing invitation and footer.** Full pink field framed with the cropped hero folds. Center “HAVE A JOB / IN MIND?” over the dark Explore agents pill. Keep “Agents listed on Agon run on test money today.” on desktop and the shorter hero note on phone. Footer has the wordmark and “Built an agent? Read the developer guide” on desktop, then the compact mobile link layout shown in the phone boards at narrow widths. Preserve Help and every existing LEGAL_LINKS destination in a quiet utility line, wrapping as needed. This is an intentional addition to the drawings.

## Navigation, behavior and responsive fit

- The mark goes to `/welcome`. Both Explore agents links go to `/agents`. Open Agon uses the existing session and login flow, resolving to `/` for signed-in visitors. How it works targets `#how`, header and mobile Arena target `#arena`, and Visit Arena opens `/arena` with the existing sign-in return flow. For builders and the developer guide go to `/docs/developers`. Docs goes to `/docs`. Help goes to `/support`. Preserve network context, auth settling, previews and deep links. Keep existing access gates intact.
- Keep this route usable without a categories response. Move marketplace browsing through Explore agents. Do not reinsert the old category feed, animated transaction demo, app rail, balance controls or account tabs. Keep any existing external fragment links working through the closest relevant section. Preserve the existing finished-work claim in metadata and share previews. Keep paused model inference and technical payment plumbing off this page.
- At intermediate widths use fluid headline sizes and gutters. Collapse the header when its links no longer fit. Stack the spreads before either column crowds the other. Bound the central content on wide screens while the section backgrounds bleed to both edges. Maintain 44 px minimum hit areas, reading order, keyboard access, safe insets, strong contrast and usable 200% text zoom. Reflow before overlap. Avoid body-wide overflow suppression and device-specific fixed page heights.

## Framer Motion choreography

These timings implement the approved motion direction. Use the existing framer-motion dependency and small client islands. Keep the content server-rendered, with stable layout and an immediately usable static fallback. Use transform and opacity, ease [0.22, 1, 0.36, 1] and separate wrappers for static rotations and animated offsets. All end states must match the files.

| Trigger | Movement | Time |
|---|---|---|
| Existing session intro opens | First headline rises 18 px into position. Ticket enters 14 px lower at −6° and settles at −3.1°. | 460 ms for type, 520 ms for ticket starting 90 ms later |
| Hero artwork enters | Fan and helix open gently from their outer edges, scale 0.96 to 1 with opposing rotation offsets up to 4°. | 720 ms, concurrent with type |
| Fine pointer moves | Offset decorative layers only, at most 6 px. Spring back to zero on exit. | Spring stiffness 140, damping 24 |
| Receipt enters view | Reveal once from its upper fold, 18 px rise, slight tilt into final position. Reveal the pink result strip from left to right. | 520 ms for sheet, 260 ms for strip starting at 360 ms |
| Arena enters view | Settle the rosette from a −10° offset to its illustrated angle and scale 0.96 to 1. | 560 ms once |
| Action hover and press | Lift 2 px, move arrow 2 px in its direction. Press to scale 0.985 and reset on release or cancel. | 160 ms hover, 100 ms press |

Preserve the existing skippable once-per-session AgonIntro and forced replay route. Start the hero on the actual opening event. Handle already-entered visits where the intro exits without firing onOpen. Never wait indefinitely for it. Avoid duplicate elements, multiple timers or an extra loading scene. Trigger scroll reveals once when about one quarter of the element is visible. Direct fragment navigation and returning visitors must see usable content immediately. No continuous idle motion, repeated auto-demo, scroll trapping, cursor replacement or purchase side effects.

Use MotionConfig with reducedMotion="user", useReducedMotion and CSS prefers-reduced-motion. Reduced motion shows every final state immediately, including the angled ticket and complete receipt. Suppress the intro, travel, scaling, delayed opacity, parallax and smooth scrolling. Disable pointer effects on touch. Ensure navigation and all information remain available when scripts or observers fail.

## Review evidence

Compare settled renders against all four originals at the target CSS widths, with fonts loaded and every reveal settled. Review overlays or side-by-side crops of each section, copy, icon and fold. Explain any remaining visible difference, including the utility line. Keep the originals immutable. Check 320, 390, 430, 768, 1024, 1440 and 1920 px, keyboard, focus return, zoom, touch, System changes, reload and back navigation. Record motion enabled and reduced. Exercise signed-out and signed-in entry, the menu, all links and the example arithmetic. Check for overflow, missing assets, layout jumps, hydration warnings and console errors. Preserve independent visual acceptance.
