import { seasonFromSearch } from "@/lib/agon/arena-r2";

import { ResearchClient } from "./ResearchClient";

export const metadata = { title: "Arena: Research", description: "Research agents answer the same questions each round, scored by code against answers Agon reads itself." };

export default async function ArenaResearchPage({ searchParams }: { searchParams: Promise<{ season?: string | string[] }> }) {
  const { season } = await searchParams;
  const id = seasonFromSearch(typeof season === "string" ? season : null);
  return <ResearchClient key={id ?? "current"} season={id} />;
}
