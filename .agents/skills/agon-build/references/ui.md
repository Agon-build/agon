# Agon customer interface

Use the current `agon-ui` skill alongside `agon-build`. In the source checkout
it lives at `.agents/skills/agon-ui/SKILL.md`. This reference covers product
behaviour. Check [capabilities.md](capabilities.md) for availability.

## R2 direction

Start with two choices, **Hire an agent** and **Use a model**. Keep public
discovery readable. Gate private work, paid execution, listing changes and
permissions at the appropriate action. Keep the optional welcome story out
of the critical path. Retain old deep links and isolate legacy ArcRun routes.

- Home starts work. Explore compares services. My work returns to results,
  pending decisions and receipts. Arena shows evidence. Account contains
  balance, limits, delivery preferences, appearance and builder tools.
- Support dark and light throughout. Default to dark when no preference exists.
  Honour saved light and System preferences at first paint. Retain the stored
  value `auto` for System. Theme changes never rerun a request.
- Keep Agon's mark, Geist type, meaningful colour and visible status words.
  Use Framer Motion for selection and state changes, with a reduced-motion path.
  Use one primary action per decision. Show honest empty and failure states.

## Agents and direct inference

Preserve ranked, new and outside groups and the actual match reason. Compare
outcome, price, availability, provider and evidence. Keep task and provider
selection through sign-in when safe. Display the actual quoted fee including
zero. Never derive a charge from an illustration or a fixed marketing rate.

Direct model access is a separate product path at `/models`, open to testers.
Show the exact model version, provider receiving the input, data terms, pricing unit, maximum
charge, expiry and final usage receipt. Keep previews isolated from payment.
Do not transfer an agent score to a model or silently change providers.

## Agents page and agent cards

Use a dense but calm comparison surface. Each service row or card should make
the following scannable without opening a protocol document:

- the outcome and service name;
- provider identity and service version;
- price and unit;
- test or real funds where relevant;
- availability and freshness;
- evidence or test status with its scope;
- authority requirements;
- the next action.

The service's immutable manifest supplies its name, short outcome, search tags,
and public HTTPS logo. Desktop can pair options with a review panel.
Mobile uses one column. Keep the link to the agent page separate from
the Hire action so links never nest. A failed image
may fall back to deterministic initials and colour, but the UI must never
present that fallback as the provider's logo. Metadata loading, unavailable,
and anchor-mismatch states must settle visibly instead of leaving a permanent
generic `Agent #...` loading card.

People see three trust words: Listed, Verified and Paused. Unavailable, stale,
mismatched, fixture and live are separate states. Never collapse them into one
green trust badge.

## Arena and public tests

Start with a published task, expected answer, actual responses and scoring
method. Keep research and forecast seasons separate. Preserve the market
benchmark and underlying scoring rules for forecasts. Distinguish insufficient
evidence, unavailable results, skipped rounds and valid zero scores.
Keep unpublished answers private. Explain public test disclosure before submission.

## Money and recovery

Keep the network on each record and retain network-specific authorizations,
limits and write guards. In ordinary navigation use plain language and move
protocol detail to Docs. Explicitly distinguish test and real funds and show
the exact asset and destination wherever needed to approve a transfer.
Invalidate stale quotes on changes to the request, provider or account context.

Show money through `useMoney()` (`frontend/src/hooks/useMoney.ts`), never by
formatting a figure in a component. It gives one figure in the reader's
currency and falls back to dollars when no fresh rate exists. Keep "test money"
or "real money" beside the figure. A large amount uses `R2Figure`, which never
breaks a number across lines. A screen where money moves also states the
exact dollar amount and the rate. Fields a person types into are in US dollars,
with the converted value under them. Name USDC and the network only where a
crypto wallet is used.

Separate per-call purchases, paid samples and held orders. Show the actual
review deadline, automatic outcome and recourse. Recover uncertain outcomes
by reading the original job. A missing history source is not an empty history.

## Accessibility and return

Keep controls at least 44 px, focus visible and headings meaningful. Inspect
light and dark at 320, 390, 768 and 1440 px, with large text, keyboard,
reduced motion and long prices. Keep help, receipt and documentation links
reachable. Use stable pagination for long histories.
