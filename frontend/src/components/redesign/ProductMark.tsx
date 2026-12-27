interface Props {
  name: "Agon" | "ArcRun";
  size?: number;
  className?: string;
  showWordmark?: boolean;
}

/// Agon's logo: pink with a dark A and "Agon" in bold, the same in light and dark (owner, 2026-12-27).
/// app/icon.svg, favicon.ico and apple-icon.png draw the same mark.
const AGON = { fill: "#FF87AE", letter: "#211C21" };

export function ProductMark({ name, size = 28, className = "", showWordmark = true }: Props) {
  const agon = name === "Agon";
  const fill = agon ? AGON.fill : "var(--accent)";
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        role="img"
        aria-label={name}
        className="flex-none"
      >
        <polygon points="0,0 26,0 32,6 32,32 0,32" fill={fill} />
        <g fill={agon ? AGON.letter : "var(--canvas)"}>
          <polygon points="3,28 8,28 14,9 11,9" />
          <polygon points="21,9 18,9 24,28 29,28" />
          <rect x="8" y="19" width="16" height="3" />
        </g>
        <rect x="14.5" y="19" width="3" height="3" fill={fill} />
      </svg>
      {showWordmark ? (
        <span
          className={agon ? "font-bold text-ink" : "font-stencil text-ink"}
          style={agon ? { fontSize: 23, letterSpacing: "-0.03em", lineHeight: 1 } : { fontSize: 20, letterSpacing: "0.08em", lineHeight: 1 }}
        >
          {agon ? name : name.toUpperCase()}
        </span>
      ) : null}
    </span>
  );
}

