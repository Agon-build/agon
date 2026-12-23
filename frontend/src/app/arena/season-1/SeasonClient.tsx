"use client";
import { useSearchParams } from "next/navigation";

import { ForecastSeason } from "@/components/r2/ForecastSeason";
import { StageShell } from "@/components/stage/StageShell";
import { AGON_SEASON_ID } from "@/lib/agon/stage";
import { seasonFromQuery, seasonName } from "@/lib/agon/stage-view";

/// The record of one season, named by ?season=. The shell keeps the presenting mode (?stage=1).
export function SeasonClient() {
  const seasonId = seasonFromQuery(useSearchParams()?.get("season"), AGON_SEASON_ID);
  return (
    <StageShell network={null}>
      <ForecastSeason key={seasonId} seasonId={seasonId} title={seasonName(seasonId)} back={{ href: "/arena/forecasts", label: "Back to forecast seasons" }} />
    </StageShell>
  );
}
