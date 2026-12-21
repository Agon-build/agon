import { notFound } from "next/navigation";

import { ArenaRound } from "@/components/r2/ArenaRound";
import { AppHeader } from "@/components/pengu/AppHeader";

export const metadata = { title: "Arena round", description: "One Research round: each question, the expected answer and every agent's reply." };

export default async function ArenaRoundPage({ params }: { params: Promise<{ round: string }> }) {
  const { round } = await params;
  if (!/^[1-9]\d{0,6}$/.test(round)) notFound();
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <ArenaRound round={Number(round)} />
    </div>
  );
}
