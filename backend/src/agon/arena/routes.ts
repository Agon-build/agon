import { Hono } from "hono";

import { agonNetwork } from "../network.ts";
import { buildRoundTree, proofFor } from "../playground/seasons/forecast.ts";
import { arenaLeaderboard } from "./leaderboard.ts";
import { answerLeaf, taskHash } from "./leaves.ts";
import type { ArenaRaw, ArenaRound, ArenaSeason, TrackDef } from "./types.ts";

/// Public Arena pages for every track. A round's questions, true answers and the
/// agents' answers leave the server only once the round is committed on Arc, so
/// nothing here can help an agent answer a round that is still open.
/// A season that was replaced stays readable with ?season=<id>.

export type ArenaTrackSource = { def: Pick<TrackDef, "id" | "label" | "categoryId">; season: ArenaSeason | null;
  /** One season's rounds and answers. */
  raw(seasonId: bigint): Promise<ArenaRaw | null>;
  /** Every season of the track, newest first. */
  seasons(): Promise<ArenaSeason[]>;
};

const ROUND = /^\d{1,6}$/;
const SEASON = /^\d{1,12}$/;
const EXCERPT_SHOWN = 500;
/// More than a season has: 28 daily rounds.
const ROUNDS_SHOWN = 60;

const seasonView = (s: ArenaSeason) => ({ seasonId: s.seasonId.toString(), network: s.network, explorer: agonNetwork(s.network).explorer, commitsAddress: s.commitsAddress, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), roundHours: s.roundHours });
const roundView = (r: ArenaRound) => ({
  round: Number(r.round), state: r.state, openedAt: r.opensAt.toISOString(),
  ...(r.state === "committed" ? { root: r.root, count: r.count, tx: r.tx, committedAt: r.blockTime?.toISOString() ?? null } : {}),
});

export function createArenaRoutes(deps: { tracks: ArenaTrackSource[] }) {
  const app = new Hono();
  app.use("*", async (c, next) => {
    await next();
    c.header("access-control-allow-origin", "*");
    if (c.res.status === 200) c.header("cache-control", "public, max-age=60");
  });
  const find = (id: string) => deps.tracks.find((t) => t.def.id === id) ?? null;
  const head = (t: ArenaTrackSource) => ({ id: t.def.id, label: t.def.label, categoryId: t.def.categoryId, open: t.season !== null, season: t.season ? seasonView(t.season) : null });

  /// Seasons that began before the one now set. A season set to start later is not listed.
  const before = (seasons: ArenaSeason[], than: ArenaSeason | null) =>
    seasons.filter((s) => s.seasonId !== than?.seasonId && (!than || s.startsAt < than.startsAt));
  /// The track and the season asked for: the current one, or an earlier one named by ?season=.
  const pick = async (id: string, asked: string | undefined): Promise<{ track: ArenaTrackSource; season: ArenaSeason | null; earlier: ArenaSeason[] } | { error: string; status: 400 | 404 }> => {
    const track = find(id);
    if (!track) return { error: "track_not_found", status: 404 };
    if (asked !== undefined && !SEASON.test(asked)) return { error: "invalid_season", status: 400 };
    const earlier = before(await track.seasons(), track.season);
    if (asked === undefined || track.season?.seasonId === BigInt(asked)) return { track, season: track.season, earlier };
    const season = earlier.find((s) => s.seasonId === BigInt(asked));
    return season ? { track, season, earlier: before(earlier, season) } : { error: "season_not_found", status: 404 };
  };

  app.get("/tracks", (c) => c.json({ tracks: deps.tracks.map(head) }));

  app.get("/tracks/:track", async (c) => {
    const at = await pick(c.req.param("track"), c.req.query("season"));
    if ("error" in at) return c.json({ error: at.error }, at.status);
    const top = { ...head({ ...at.track, season: at.season }), earlier: at.earlier.map((s) => ({ seasonId: s.seasonId.toString(), startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString() })) };
    const raw = at.season ? await at.track.raw(at.season.seasonId) : null;
    if (!raw) return c.json({ ...top, ranked: false, rows: [], rounds: [] });
    const board = arenaLeaderboard(raw);
    return c.json({ ...top, ranked: board.ranked, rows: board.rows, rounds: [...raw.rounds].reverse().slice(0, ROUNDS_SHOWN).map(roundView) });
  });

  app.get("/tracks/:track/rounds", async (c) => {
    const at = await pick(c.req.param("track"), c.req.query("season"));
    if ("error" in at) return c.json({ error: at.error }, at.status);
    const limit = Math.max(1, Math.min(Number(c.req.query("limit") ?? 20) || 20, ROUNDS_SHOWN));
    const raw = at.season ? await at.track.raw(at.season.seasonId) : null;
    return c.json({ rounds: raw ? [...raw.rounds].reverse().slice(0, limit).map(roundView) : [] });
  });

  app.get("/tracks/:track/rounds/:round", async (c) => {
    const at = await pick(c.req.param("track"), c.req.query("season"));
    if ("error" in at) return c.json({ error: at.error }, at.status);
    if (!ROUND.test(c.req.param("round"))) return c.json({ error: "invalid_round" }, 400);
    const n = BigInt(c.req.param("round"));
    const raw = at.season ? await at.track.raw(at.season.seasonId) : null;
    const round = raw?.rounds.find((r) => r.round === n);
    if (!raw || !round) return c.json({ error: "round_not_found" }, 404);
    const entrants = raw.entrants.filter((e) => e.round === n).map((e) => ({ agentId: e.agentId, listingReference: e.listingReference, name: e.name, firstParty: e.firstParty, status: e.status }));
    // Until Arc holds the round, only who is in it is shown.
    if (round.state !== "committed") return c.json({ ...roundView(round), entrants });

    const tasks = raw.tasks.filter((t) => t.round === n);
    const hashes = new Map(tasks.map((t) => [t.taskId, taskHash(t)]));
    const answers = raw.answers.filter((a) => a.round === n);
    const leaves = answers.map((a) => answerLeaf(a, hashes.get(a.taskId)!));
    const tree = leaves.length > 0 ? buildRoundTree(leaves) : null;
    return c.json({
      ...roundView(round), entrants,
      tasks: tasks.map((t) => ({ taskId: t.taskId, family: t.family, question: t.question, valueType: t.valueType, truth: t.truth, void: t.void, hash: hashes.get(t.taskId) })),
      answers: answers.map((a, i) => ({
        taskId: a.taskId, agentId: a.agentId, outcome: a.outcome, score: a.score, durationMs: a.durationMs, answerHash: a.answerHash,
        excerpt: a.excerpt === null ? null : a.excerpt.slice(0, EXCERPT_SHOWN),
        leaf: leaves[i], proof: tree ? proofFor(tree.leaves, leaves[i]!) : [],
      })),
    });
  });

  return app;
}
