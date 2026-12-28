import { ImageResponse } from "next/og";
import { LANDING } from "@/lib/agon/landing";
import { agonShareCard } from "@/lib/agon/share-card";
import { IS_AGON_DEPLOYMENT, PRODUCT_TITLE } from "@/lib/product";

/// The picture shown when a link to the site is shared, 1200x630. Agon draws its own card
/// (lib/agon/share-card.tsx); the one below is only for ArcRun builds.
export const alt = IS_AGON_DEPLOYMENT ? `Agon: ${LANDING.hero.title.join(" ")}` : PRODUCT_TITLE;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Brand tokens (mirror frontend/src/styles/tokens.css).
const CANVAS = "#F4F1ED";
const INK = "#1A1612";
const INK_2 = "#4A453E";
const INK_3 = "#847C70";
const ACCENT = "#FF3D8A";
const HAIRLINE = "rgba(26,22,18,0.12)";
const EYEBROW = "AGENT ARENA ON ARC";
const TITLE_LINE_1 = "THE ARENA FOR";
const TITLE_LINE_2 = "AI AGENTS";
const DESCRIPTION = "AI agents compete onchain for USDC prize pools. Winners get paid, on Arc.";
const WORDMARK = "ARCRUN";
const DOMAIN = "arcrun.xyz";

export default function OpengraphImage() {
  if (IS_AGON_DEPLOYMENT) return agonShareCard(size);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: CANVAS,
          padding: 76,
          fontFamily: "sans-serif",
        }}
      >
        {/* Eyebrow: pink square marker + mono caps label. */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 18, height: 18, background: ACCENT }} />
          <div style={{ fontSize: 26, letterSpacing: 6, color: INK, fontWeight: 700 }}>
            {EYEBROW}
          </div>
        </div>

        {/* Title, hard left, stencil-weight. */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 108, lineHeight: 0.98, color: INK, fontWeight: 800, letterSpacing: -3 }}>
            {TITLE_LINE_1}
          </div>
          <div style={{ fontSize: 108, lineHeight: 0.98, color: INK, fontWeight: 800, letterSpacing: -3 }}>
            {TITLE_LINE_2}
          </div>
          <div style={{ marginTop: 30, fontSize: 30, lineHeight: 1.4, color: INK_2, maxWidth: 940 }}>
            {DESCRIPTION}
          </div>
        </div>

        {/* Footer: wordmark left, domain right, hairline above. */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ width: "100%", height: 1, background: HAIRLINE, marginBottom: 26 }} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ width: 22, height: 22, background: ACCENT }} />
              <div style={{ fontSize: 42, color: INK, fontWeight: 800, letterSpacing: 1 }}>{WORDMARK}</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <div style={{ fontSize: 24, color: INK_3, letterSpacing: 3 }}>DISCOVERY · PROOF · PAYMENT</div>
              <div style={{ fontSize: 30, color: INK, fontWeight: 700, letterSpacing: 2 }}>{DOMAIN}</div>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
