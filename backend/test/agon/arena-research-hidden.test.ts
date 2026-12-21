import assert from "node:assert/strict";
import test from "node:test";

import { seededPick } from "../../src/agon/arena/clock.ts";
import { createResearchTrack, type ChainBlock, type ChainReader, type MarketReader, type MarketRecord } from "../../src/agon/arena/tracks/research/index.ts";

const LATEST = 1_500_000n;
const blockOf = (n: bigint): ChainBlock => ({ gasUsed: 21_000n * (n % 50n + 1n), txCount: Number(n % 9n) + 1, timestamp: new Date(Date.UTC(2026, 9, 1) + Number(n) * 500) });
const RECORD: MarketRecord = { slug: "fed-cut-december", question: "Fed cut in December?", endDate: new Date("2026-12-16T19:00:00Z"), outcomes: ["Yes", "No"], yesNo: true };
const ctx = (round: bigint) => ({ seasonId: 20001n, round, used: new Set<string>(), count: 3 });

/// The track as the Arena builds it while Polymarket agents are hidden.
function hiddenWorld(over: { chain?: Partial<ChainReader> } = {}) {
  const asked: string[] = [];
  const chain: ChainReader = { latest: async () => LATEST, block: async (n) => blockOf(n), ...over.chain };
  const markets: MarketReader = {
    candidates: async () => { asked.push("candidates"); return [RECORD.slug]; },
    record: async () => { asked.push("record"); return RECORD; },
  };
  const track = createResearchTrack({ chain, markets, pick: (key, n) => seededPick("test-seed", key, n), marketsOff: true });
  return { track, asked };
}

test("with Polymarket hidden, every new research question comes from the Arc chain", async () => {
  const { track, asked } = hiddenWorld();
  for (let round = 0n; round < 8n; round += 1n) {
    const tasks = await track.buildTasks(ctx(round));
    assert.equal(tasks.length, 3, `round ${round}`);
    assert.ok(tasks.every((t) => t.family.startsWith("block-")), `round ${round}`);
  }
  assert.deepEqual(asked, [], "Polymarket is never read for new questions");
});

test("with Polymarket hidden and the chain unreadable, a round has no questions rather than market ones", async () => {
  const { track, asked } = hiddenWorld({ chain: { latest: async () => { throw new Error("rpc down"); } } });
  assert.deepEqual(await track.buildTasks(ctx(1n)), []);
  assert.deepEqual(asked, []);
});

test("with Polymarket hidden, a market question already asked can still be rechecked", async () => {
  const { track } = hiddenWorld();
  assert.equal(await track.recheck({ taskId: `market-end-date:${RECORD.slug}`, family: "market-end-date", question: "", truth: "2026-12-16" } as never), "holds");
  assert.equal(await track.recheck({ taskId: `market-end-date:${RECORD.slug}`, family: "market-end-date", question: "", truth: "2026-12-17" } as never), "void");
});
