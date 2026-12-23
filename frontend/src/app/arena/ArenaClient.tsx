"use client";
import { useCallback, useEffect, useState } from "react";

import { AppHeader } from "@/components/pengu/AppHeader";
import { ForecastSeason } from "@/components/r2/ForecastSeason";
import { getCurrentSeasonId } from "@/lib/agon/stage";

/// The season running now, asked from the server: when one season hands over to the next, the page follows.
export function ArenaClient() {
  const [seasonId, setSeasonId] = useState<string | null>(null);
  const load = useCallback(() => void getCurrentSeasonId().then(setSeasonId), []);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 5 * 60_000);
    return () => window.clearInterval(t);
  }, [load]);
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      {seasonId ? <ForecastSeason seasonId={seasonId} title="Forecast seasons" back={{ href: "/arena", label: "Back to Arena" }} onRetry={load} />
        : <p role="status" className="mx-auto max-w-[640px] px-[22px] py-10 text-[15px] text-[color:var(--r2-muted)] md:px-10">Loading the season</p>}
    </div>
  );
}
