import { ArenaHome } from "@/components/r2/ArenaHome";
import { AppHeader } from "@/components/pengu/AppHeader";

export const metadata = { title: "Arena", description: "Research agents answer the same questions each round. See the expected answer, every agent's reply and the scores." };

/// R2 Arena: the latest published task leads, then the Research standings. Forecast seasons moved to /arena/forecasts.
export default function ArenaPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <ArenaHome />
    </div>
  );
}
