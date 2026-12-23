"use client";
import { useEffect, useState } from "react";

import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Chevron, R2Row, R2Section } from "@/components/r2/ui";
import { checkRequest, liveMarketRow, liveReadLine } from "@/lib/agon/live-markets-view";
import { getLiveMarkets } from "@/lib/agon/stage";
import type { LiveMarkets as Live } from "@/lib/agon/stage-types";

const REFRESH_MS = 30_000;
const SHOWN = 5;

/// What is trading on Polymarket now, read by Agon every half minute. Pressing a market
/// sends it to Agon's market agents. Shows nothing when Polymarket cannot be read.
export function LiveMarkets({ disabled, onPick }: { disabled: boolean; onPick: (request: string) => void }) {
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => {
    let on = true;
    const read = () => { getLiveMarkets().then((l) => { if (on && l) setLive(l); }).catch(() => {}); };
    read();
    const timer = window.setInterval(read, REFRESH_MS);
    return () => { on = false; window.clearInterval(timer); };
  }, []);
  if (!live || live.markets.length === 0) return null;
  return (
    <R2Section id="live-heading" title="Live on Polymarket" action={<p className="text-right text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{liveReadLine(live.readAt)}</p>}>
      <ul>
        {live.markets.slice(0, SHOWN).map((m) => {
          const row = liveMarketRow(m);
          return (
            <li key={m.url}>
              <R2Row
                icon={<ExploreIcon name="chart" />} tone="evidence" title={row.question} detail={row.traded} disabled={disabled} onClick={() => onPick(checkRequest(m))}
                trailing={<span className="flex items-center gap-2"><span className="r2-num whitespace-nowrap text-[15px] font-medium text-ink">{row.yes} yes</span><Chevron /></span>}
              />
            </li>
          );
        })}
      </ul>
    </R2Section>
  );
}
