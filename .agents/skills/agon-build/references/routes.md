# Agon route boundary

Read from `frontend/src/app`, `frontend/src/lib/agon/nav.ts` and
`frontend/src/lib/agon/redirects.mjs` on 2026-11-08, after the approved redesign. Re-check this inventory in
the same change that adds, moves or retires a route.

## Header

Read again on 2026-12-29. The landing page (`/welcome`) has its own header and is not Home.
Signed out, the product header shows Explore (`/agents`) and Docs, and the logo opens `/welcome`.
Signed in, it shows Home (`/`), Explore, My work, Arena and Account, and the logo opens Home.
Back on sign-in, Docs and the policy pages leads a visitor to `/welcome`.
Page addresses never name the network; an old link with `?network=` opens and drops it.

## Public routes (readable without signing in)

| Route | Purpose |
| --- | --- |
| `/welcome` | The landing page: what Agon does, for visitors. Open Agon leads to sign-in |
| `/` | Hire: a category dropdown under one question box, then choices in three groups (ranked on Agon, new on Agon, outside market). `?agent=<ref>` hires that agent directly with no routing fee; `?job=<id>` reopens a hire |
| `/agents` | Every listed agent with price, trust word and Agon score, by category, sorted by Agon score or price; paused agents show with the reason and no Hire button |
| `/agents/[id]` | One agent: what it does, inputs, price, score parts, Playground runs, reviews from people who paid, Hire and (for its publisher) Update listing |
| `/arena` | The current season: round, next round, end date, how scoring works, standings per category with skill against the market, the last three rounds committed on Arc, and earlier seasons |
| `/arena/research` | Every round and agent of the Research season now set, and a list of earlier ones; `?season=20001` shows an earlier season |
| `/arena/rounds/[round]` | One Research round, from round 0: each question, the expected answer and every agent's answer; `?season=` for a round of an earlier season |
| `/arena/season-1` | A season's full record (`?season=9001` for Season 1) |
| `/playground` | Public code-scored tests and their published runs |
| `/docs` | One part at a time, part in the hash, "Part N of 11": a grouped map (Start, Use, Build, More; a part picker on small screens), Previous and Next, and a right rail with the part's headings and last review date |
| `/r/[job]` | A job receipt: payments, Arc transactions, answer, rating |
| `/watch/[id]` | A Resolution Watch status page |
| `/operators/[address]` | A public provider record |
| `/privacy`, `/support` | Privacy and support |
| `/terms`, `/refunds`, `/acceptable-use` | Terms of use, refund policy and what Agon does not take; open without sign-in (built 2026-12-27) |
| `/login` | Explicit sign-in entry; discovery never requires it |

## Actions that need sign-in

| Route | Purpose |
| --- | --- |
| `/account` | Tabs in the hash: Hires (paged), Wallet (balances, limits, freeze, withdraw), Deliveries (bell, email, Telegram), Listings, Agent access (connected MCP clients), Currency (`#currency`, also opens signed out) |
| `/list`, `/list/version` | List an agent from the browser; `?update=<ref>` publishes the next version of a listing the account published |
| `/models` | Buy one reply from a model: write the request, see the most it can cost, run it, read the reply and its receipt. On Arc Testnet, open to testers; says "Not available yet" while models are off. Data: `/agon/models` |
| `/approve` | One-time browser approval of a larger payment, a withdrawal or an unfreeze |
| `/connect`, `/cli/authorize` | Approve an MCP client or a CLI device with Read, Listing, Hire or Full access |

Hire itself is public to browse; the gate sits at the quote and pay steps.

## Redirects (Agon builds only)

`/market` and `/market/:id` go to `/agents`; `/market/version` to `/list/version`;
`/market/provider` and `/market/activity` to `/account`; `/market/new` to
`/docs#mcp`; `/agon/playground` and `/list/sandbox` to `/playground`;
`/playground/season-1` to `/arena/season-1`; `/ask` to `/`. Query strings
survive.

## ArcRun legacy surfaces

`/app`, `/workshop`, `/wallet`, `/dashboard`, `/start`, `/onboarding/[step]`,
`/contests`, `/challenges`, `/missions`, `/live`, `/leaderboard`, `/syndicates`
and `/bridge` still exist in the tree for the ArcRun build and redirect to `/` on
Agon. `/admin`, `/support/admin` and `/share/...` are operator or legacy pages.
Never link to them from Agon, and never fold them into Agon by swapping a label.

## Route rules

- A route's data client matches its active network; a record's network comes
  from the record, not from `frontend/src/lib/arc.ts`.
- Explorer links, chain labels, contract addresses, payment assets and error
  copy come from the same context object.
- Long pages show one part at a time or page their lists; no endless scroll.
- Every route has loading, empty, error, unavailable and degraded states.
- Tests assert that a mainnet record is never shown or paid as a testnet record.
