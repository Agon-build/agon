import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

import { LANDING } from "./landing";

/// The picture shown when an Agon link is shared: the top of the landing page (/welcome) at
/// 1200x630, with its own words and paper shapes. It is drawn at build time. The renderer reads no
/// CSS variables, so these are the day values from components/landing/landing.module.css.
const CANVAS = "#FFFAF5", INK = "#201B21", SOFT = "#51474F", LABEL = "#67535B", TICKET = "#FF80AB", ON_TICKET = "#221922";

const root = (...path: string[]) => join(process.cwd(), ...path);
const font = (path: string) => readFile(root("node_modules/geist/dist/fonts", path));
const picture = (svg: string | Buffer) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const shape = async (name: string) => picture(await readFile(root("public/landing", `${name}.svg`)));

const wash = (id: string, color: string, opacity: number) =>
  `<radialGradient id="${id}"><stop stop-color="${color}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
const WASHES = picture(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs>${wash("a", "#FFC2D0", 0.73)}${wash("b", "#FFB17C", 0.55)}${wash("c", "#CFA6FF", 0.57)}</defs>` +
    `<ellipse cx="588" cy="200" rx="648" ry="378" fill="url(#a)"/><ellipse cx="60" cy="419" rx="408" ry="336" fill="url(#b)"/><ellipse cx="1176" cy="343" rx="384" ry="336" fill="url(#c)"/></svg>`,
);

/// Words set apart by hand: the renderer spaces them unevenly at this size. A word after a Y sits
/// closer, because the Y leaves its own gap.
const spaced = (text: string) => text.split(" ").map((word, i, all) => <span key={i} style={{ marginLeft: all[i - 1]?.endsWith("Y") ? -14 : 0 }}>{word}</span>);

export async function agonShareCard(size: { width: number; height: number }) {
  const [heavy, medium, mono, fan, helix, seal] = await Promise.all([
    font("geist-sans/Geist-UltraBlack.ttf"), font("geist-sans/Geist-Medium.ttf"), font("geist-mono/GeistMono-Medium.ttf"),
    shape("fan"), shape("helix"), shape("seal"),
  ]);
  const { label, title, copy } = LANDING.hero;
  return new ImageResponse(
    (
      <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", background: CANVAS, fontFamily: "Geist", color: INK }}>
        <img alt="" src={WASHES} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
        <img alt="" src={fan} width={391} height={506} style={{ position: "absolute", left: -200, top: 118 }} />
        <img alt="" src={helix} width={425} height={512} style={{ position: "absolute", left: 1024, top: 58 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 58 }}>
          <svg width="46" height="46" viewBox="0 0 32 32">
            <polygon points="0,0 26,0 32,6 32,32 0,32" fill={INK} />
            <polygon points="3,28 8,28 14,9 11,9" fill={CANVAS} />
            <polygon points="21,9 18,9 24,28 29,28" fill={CANVAS} />
            <rect x="8" y="19" width="16" height="3" fill={CANVAS} />
            <rect x="14.5" y="19" width="3" height="3" fill={INK} />
          </svg>
          <div style={{ fontFamily: "Campaign", fontSize: 40, letterSpacing: -2 }}>Agon</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 40, fontFamily: "Mono", fontSize: 20, letterSpacing: 1.9, color: LABEL }}>
          <img alt="" src={seal} width={18} height={18} />
          {label.toUpperCase()}
          <img alt="" src={seal} width={18} height={18} />
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: 22, fontFamily: "Campaign", fontSize: 110, lineHeight: 1, letterSpacing: -5.3 }}>{spaced(title[0].toUpperCase())}</div>
        <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", width: 730, height: 122, marginTop: 14, transform: "rotate(-3.1deg)" }}>
          <svg width="730" height="122" viewBox="0 0 730 122" style={{ position: "absolute", left: 0, top: 0 }}>
            <polygon points="0,0 702,0 730,29 730,122 0,122" fill={TICKET} />
          </svg>
          <div style={{ display: "flex", gap: 18, fontFamily: "Campaign", fontSize: 104, lineHeight: 1, letterSpacing: -5, color: ON_TICKET }}>{spaced(title[1].toUpperCase())}</div>
        </div>
        <div style={{ display: "flex", gap: 9, marginTop: 40, fontSize: 32, letterSpacing: -0.9, color: SOFT }}>{spaced(`${copy[1]} ${copy[2]}`)}</div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Geist", data: medium, weight: 500 },
        { name: "Campaign", data: heavy, weight: 900 },
        { name: "Mono", data: mono, weight: 500 },
      ],
    },
  );
}
