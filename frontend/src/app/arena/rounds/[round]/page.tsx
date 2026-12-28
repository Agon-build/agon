import { notFound } from "next/navigation";

import { ArenaRound } from "@/components/r2/ArenaRound";
import { AppHeader } from "@/components/pengu/AppHeader";
import { roundFromPath, seasonFromSearch } from "@/lib/agon/arena-r2";

export const metadata = { title: "Arena round", description: "One Research round: each question, the expected answer and every agent's reply." };

export default async function ArenaRoundPage({ params, searchParams }: { params: Promise<{ round: string }>; searchParams: Promise<{ season?: string | string[] }> }) {
  const round = roundFromPath((await params).round);
  const { season } = await searchParams;
  if (round === null) notFound();
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <ArenaRound round={round} season={seasonFromSearch(typeof season === "string" ? season : null)} />
    </div>
  );
}
