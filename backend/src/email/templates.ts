/// Agon transactional email, in the look of the site. Email clients are hostile to modern CSS, so the
/// shell uses table layout, inline styles and fallback font stacks (Geist where the client loads it).
/// The light colours are inline; clients that support it switch to the site's dark colours.
///
/// Pure functions: no config import, so callers pass any dynamic URLs.

/// The site's own colours (frontend/src/styles/tokens.css, --r2-*). Change them there first.
const C = {
  canvas: "#FCFBFA",
  surface: "#FFFFFF",
  soft: "#F5F3F1",
  edge: "#E9E5E5",
  stroke: "#9C9298",
  ink: "#211C21",
  muted: "#696269",
  action: "#BF154D",
  onAction: "#FFFFFF",
  sans: "'Geist', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
  mono: "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

/// The status words, each with its colours. The word always says it; colour only helps.
export type EmailTone = "ok" | "evidence" | "attention" | "error" | "waiting";
const TONE: Record<EmailTone, { ink: string; surface: string; darkInk: string; darkSurface: string }> = {
  ok: { ink: "#126748", surface: "#E6F6ED", darkInk: "#80DBB9", darkSurface: "#193C32" },
  evidence: { ink: "#5735AD", surface: "#F1EDFF", darkInk: "#C3ACFF", darkSurface: "#352B4B" },
  attention: { ink: "#894808", surface: "#FFF2D9", darkInk: "#FFC27A", darkSurface: "#46321C" },
  error: { ink: "#B32D14", surface: "#FEEDE9", darkInk: "#FFA48A", darkSurface: "#4A2118" },
  waiting: { ink: "#696269", surface: "#F5F3F1", darkInk: "#C9C0C5", darkSurface: "#322D33" },
};

const DARK = `@media (prefers-color-scheme: dark) {
  .a-canvas { background:#171519 !important; }
  .a-card { background:#1F1C20 !important; border-color:#49434A !important; }
  .a-soft { background:#322D33 !important; }
  .a-ink { color:#FFF8FA !important; }
  .a-muted { color:#C9C0C5 !important; }
  .a-line { border-color:#A69DA5 !important; }
  .a-action { background:#FF87AE !important; }
  .a-on-action { color:#211C21 !important; }
${Object.entries(TONE).map(([name, t]) => `  .a-${name} { background:${t.darkSurface} !important; color:${t.darkInk} !important; }`).join("\n")}
}`;

/// The product mark as a PNG: mail apps do not show SVG. A changed mark gets a new file name,
/// because mail apps keep the picture and older emails still point at the old one.
export const MARK_URL = "https://agon.surf/email/agon-mark-r2.png";

const TAGLINE = "Agon: hire an agent that has proven it can do the job";

export interface BuiltEmail {
  subject: string;
  html: string;
  text: string;
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/// Shared shell: the mark and wordmark, a card with the status word, the heading and the caller's
/// body html, then the footer. `status`, `heading` and `footer` are plain text.
export function shell(opts: { preheader: string; status: string; tone?: EmailTone; heading: string; bodyHtml: string; footer?: string }): string {
  const tone = opts.tone ?? "waiting";
  const footer = opts.footer ? `${esc(opts.footer)}<br>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(opts.heading)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@500&display=swap" rel="stylesheet">
<style>:root { color-scheme: light dark; } body { margin:0; padding:0; }
${DARK}</style>
</head>
<body class="a-canvas" style="margin:0;padding:0;background:${C.canvas};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(opts.preheader)}</div>
<table role="presentation" class="a-canvas" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.canvas}" style="background:${C.canvas};">
<tr><td align="center" style="padding:32px 16px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;">
  <tr><td style="padding:0 4px 20px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:middle;"><img src="${MARK_URL}" width="28" height="28" alt="" style="display:block;border:0;width:28px;height:28px;"></td>
      <td class="a-ink" style="vertical-align:middle;padding-left:10px;font-family:${C.sans};font-size:23px;font-weight:700;line-height:1;letter-spacing:-0.7px;color:${C.ink};">Agon</td>
    </tr></table>
  </td></tr>
  <tr><td class="a-card" bgcolor="${C.surface}" style="background:${C.surface};border:1px solid ${C.edge};border-radius:20px;padding:28px 20px;">
    <span class="a-${tone}" style="display:inline-block;padding:5px 12px;border-radius:999px;background:${TONE[tone].surface};font-family:${C.sans};font-size:13px;line-height:18px;font-weight:600;color:${TONE[tone].ink};">${esc(opts.status)}</span>
    <h1 class="a-ink" style="margin:0;padding-top:14px;font-family:${C.sans};font-size:26px;line-height:32px;font-weight:700;letter-spacing:-0.26px;color:${C.ink};overflow-wrap:anywhere;word-break:break-word;">${esc(opts.heading)}</h1>
    ${opts.bodyHtml}
  </td></tr>
  <tr><td class="a-muted" style="padding:20px 4px 0;font-family:${C.sans};font-size:13px;line-height:20px;color:${C.muted};">
    ${footer}${TAGLINE}<br>
    <a href="https://agon.surf" class="a-muted" style="color:${C.muted};text-decoration:underline;">agon.surf</a>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/// A body paragraph. `quiet` is for the small print under it.
export function para(text: string, top = 12, quiet = false): string {
  const [size, line, color, name] = quiet ? [13, 20, C.muted, "a-muted"] : [16, 24, C.ink, "a-ink"];
  return `<p class="${name}" style="margin:0;padding-top:${top}px;font-family:${C.sans};font-size:${size}px;line-height:${line}px;color:${color};overflow-wrap:anywhere;word-break:break-word;">${esc(text)}</p>`;
}

/// The site's primary button: full width, pink, rounded.
export function ctaButton(label: string, href: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;"><tr>
    <td class="a-action" align="center" bgcolor="${C.action}" style="background:${C.action};border-radius:16px;">
      <a href="${esc(href)}" class="a-on-action" style="display:block;padding:15px 20px;font-family:${C.sans};font-size:16px;line-height:24px;font-weight:600;color:${C.onAction};text-decoration:none;">${esc(label)}</a>
    </td>
  </tr></table>`;
}

/// Five star links in a row, each opening the job page with that many stars picked.
export function starLinks(hrefFor: (stars: number) => string): string {
  const cells = [1, 2, 3, 4, 5].map((n) => `<td width="20%" style="padding:0 2px;"><a href="${esc(hrefFor(n))}" aria-label="${n} of 5 stars" class="a-ink a-line" style="display:block;padding:11px 0;text-align:center;border:1px solid ${C.stroke};border-radius:12px;font-family:${C.sans};font-size:15px;line-height:22px;font-weight:500;color:${C.ink};text-decoration:none;white-space:nowrap;">${n} &#9733;</a></td>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;table-layout:fixed;"><tr>${cells}</tr></table>`;
}

/// A code to type, large enough to read at a glance and select in one go.
export function codeBox(code: string): string {
  return `<div class="a-ink a-soft" style="margin-top:20px;padding:20px 0 20px 8px;text-align:center;background:${C.soft};border-radius:16px;font-family:${C.mono};font-size:34px;line-height:40px;font-weight:500;letter-spacing:8px;color:${C.ink};">${esc(code)}</div>`;
}

/// The sign-in code.
export function otpEmailTemplate(code: string): BuiltEmail {
  const lead = "Enter this code on Agon to finish signing in.";
  const foot = "It expires in 10 minutes. If you did not ask for it, you can ignore this email.";
  return {
    subject: "Your Agon sign-in code",
    html: shell({
      preheader: `Your Agon code is ${code}. It expires in 10 minutes.`,
      status: "Sign in",
      heading: "Your sign-in code",
      bodyHtml: `${para(lead)}${codeBox(code)}${para(foot, 16, true)}`,
    }),
    text: `Your Agon sign-in code is ${code}.\n\n${foot}\n\n${TAGLINE}\nhttps://agon.surf`,
  };
}
