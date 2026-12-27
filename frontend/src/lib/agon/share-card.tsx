import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

import { LANDING } from "./landing";

/// The picture shown when an Agon link is shared. It is drawn at build time. The renderer
/// reads no CSS variables, so these are the light R2 values from tokens.css.
const CANVAS = "#FCFBFA", INK = "#211C21", MUTED = "#696269", MARK = "#FF87AE", PANEL = "#F1EDFF";
const FAN = [["#2B1D4F", 6], ["#6240D8", 6], ["#A78BFA", 6], ["#E6DCFF", 5]] as const;
const BLADES = FAN.flatMap(([fill, n]) => Array.from({ length: n }, () => fill));

const font = (name: string) => readFile(join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans", name));

export async function agonShareCard(size: { width: number; height: number }) {
  const [regular, bold] = await Promise.all([font("Geist-Regular.ttf"), font("Geist-Bold.ttf")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: CANVAS, fontFamily: "Geist", color: INK }}>
        <div style={{ width: 760, height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 64px 72px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <svg width="56" height="56" viewBox="0 0 32 32">
              <polygon points="0,0 26,0 32,6 32,32 0,32" fill={MARK} />
              <polygon points="3,28 8,28 14,9 11,9" fill={INK} />
              <polygon points="21,9 18,9 24,28 29,28" fill={INK} />
              <rect x="8" y="19" width="16" height="3" fill={INK} />
              <rect x="14.5" y="19" width="3" height="3" fill={MARK} />
            </svg>
            <div style={{ fontSize: 46, fontWeight: 700, letterSpacing: -1.4 }}>Agon</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 88, lineHeight: 1.04, fontWeight: 700, letterSpacing: -3 }}>{LANDING.title}</div>
            <div style={{ marginTop: 28, fontSize: 32, lineHeight: 1.35, color: MUTED }}>{LANDING.lead}</div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>agon.surf</div>
        </div>
        <div style={{ width: 440, height: "100%", display: "flex", alignItems: "center", justifyContent: "center", paddingLeft: 40 }}>
          <div style={{ width: 340, height: 470, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 40, background: PANEL }}>
            <svg width="300" height="236" viewBox="8 2 122 96">
              <path d="M76 70 122 29 130 26V64Z" fill="#E6DCFF" />
              <path d="M76 70 130 64V96L76 79Z" fill="#CEC3E4" />
              {BLADES.map((fill, i) => (
                <path key={i} d="M75 70 71.2 11Q71.2 8 75 8 78.8 8 78.8 11Z" transform={`rotate(${i * 7 - 108.5} 75 70)`} fill={fill} stroke="#FFFFFF" strokeWidth="0.7" />
              ))}
            </svg>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Geist", data: regular, weight: 400 }, { name: "Geist", data: bold, weight: 700 }] },
  );
}
