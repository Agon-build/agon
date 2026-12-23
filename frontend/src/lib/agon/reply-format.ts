/// Turns a model's reply into blocks the page can draw: headings, lists, tables, code, bold.
/// The reply is untrusted text. Nothing here makes HTML or a link, anything not understood
/// stays as written, and a reply that stopped halfway still reads. Copy keeps the original.
/// No lookbehind in the patterns: Safari before 16.4 cannot load a file that has one.
export type Span = { text: string; bold?: true; italic?: true; code?: true };
export type Block =
  | { kind: "text" | "quote"; spans: Span[] }
  | { kind: "heading"; level: number; spans: Span[] }
  | { kind: "list"; ordered: boolean; start: number; depth: number; items: Span[][] }
  | { kind: "code"; text: string }
  | { kind: "table"; head: Span[][]; rows: Span[][][] }
  | { kind: "rule" };
type Style = Omit<Span, "text">;

const wordy = (c: string | undefined) => c !== undefined && /[A-Za-z0-9_]/.test(c);

/// The formatting that starts at `i`, if any.
function markAt(text: string, i: number, style: Style): { end: number; spans: Span[] } | null {
  const c = text[i]!, before = text[i - 1], rest = text.slice(i);
  const found = (m: RegExpMatchArray | null, spans: (m: RegExpMatchArray) => Span[]) => (m ? { end: i + m[0].length, spans: spans(m) } : null);
  if (c === "`") return found(rest.match(/^`([^`\n]+)`/), (m) => [{ ...style, text: m[1]!, code: true }]);
  // Only at the start of a word, so a Windows path keeps its backslashes.
  if (c === "\\") return wordy(before) || before === "\\" || before === ":" ? null : found(rest.match(/^\\([*_`#])/), (m) => [{ ...style, text: m[1]! }]);
  if (c === "[" || c === "!") {
    return found(rest.match(/^!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/), (m) => (m[1] === m[2] ? [{ ...style, text: m[2]! }] : [...inline(m[1]!, style), { ...style, text: ` (${m[2]})` }]));
  }
  if ((c !== "*" && c !== "_") || before === c) return null;
  const bold = rest.match(/^\*\*(\S|\S[\s\S]*?\S)\*\*(?!\*)/);
  if (bold && !(wordy(before) && wordy(rest[bold[0].length]))) return found(bold, (m) => inline(m[1]!, { ...style, bold: true }));
  const italic = rest.match(c === "*" ? /^\*([^\s*]|[^\s*][^*\n]*[^\s*])\*(?!\*)/ : /^_([^\s_]|[^\s_][^_\n]*[^\s_])_(?!_)/);
  return italic && !wordy(before) && !wordy(rest[italic[0].length]) ? found(italic, (m) => inline(m[1]!, { ...style, italic: true })) : null;
}

export function inline(text: string, style: Style = {}): Span[] {
  const out: Span[] = [];
  const add = (s: Span) => {
    const last = out.at(-1);
    if (last && last.bold === s.bold && last.italic === s.italic && last.code === s.code) last.text += s.text;
    else if (s.text) out.push({ ...s });
  };
  let from = 0;
  for (let i = 0; i < text.length;) {
    const mark = markAt(text, i, style);
    if (!mark) { i++; continue; }
    add({ ...style, text: text.slice(from, i) });
    mark.spans.forEach(add);
    i = from = mark.end;
  }
  add({ ...style, text: text.slice(from) });
  return out;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").replace(/\\\|/g, "\0").split("|").map((c) => inline(c.replace(/\0/g, "|").trim()));

export function formatReply(reply: string): Block[] {
  const lines = reply.replace(/\r\n?/g, "\n").split("\n");
  const out: Block[] = [];
  let indents: number[] = [];
  /// Lines still being gathered, and where they go when they end.
  let open: { lines: string[]; put: (spans: Span[]) => void } | null = null;
  const close = () => { if (open) open.put(inline(open.lines.join("\n"))); open = null; };
  const push = (b: Block) => { close(); indents = []; out.push(b); };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim()) { close(); continue; }

    const fence = line.match(/^\s*(`{3,}|~{3,})[^`]*$/);
    if (fence) {
      const code: string[] = [];
      while (++i < lines.length && lines[i]!.trim() !== fence[1]) code.push(lines[i]!);
      push({ kind: "code", text: code.join("\n") });
      continue;
    }
    const heading = line.match(/^ {0,3}(#{1,6})\s+(.*?)(\s+#+)?\s*$/);
    if (heading) { push({ kind: "heading", level: heading[1]!.length, spans: inline(heading[2]!) }); continue; }
    if (/^ {0,3}([-*_])( *\1){2,}\s*$/.test(line)) { push({ kind: "rule" }); continue; }
    if (line.includes("|") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(lines[i + 1] ?? "")) {
      const rows: Span[][][] = [];
      const head = cells(line);
      for (i++; i + 1 < lines.length && lines[i + 1]!.includes("|"); i++) rows.push(cells(lines[i + 1]!));
      push({ kind: "table", head, rows });
      continue;
    }
    if (/^ {0,3}>/.test(line)) {
      const quote = [line];
      while (/^ {0,3}>/.test(lines[i + 1] ?? "")) quote.push(lines[++i]!);
      push({ kind: "quote", spans: inline(quote.map((q) => q.replace(/^ {0,3}> ?/, "")).join("\n")) });
      continue;
    }
    const point = line.match(/^(\s*)(?:[-*•]|(\d{1,9})[.)])\s+(.*)$/);
    if (point) {
      close();
      const indent = point[1]!.length, ordered = point[2] !== undefined, n = Number(point[2] ?? 1);
      while (indents.length > 1 && indents.at(-1)! > indent) indents.pop();
      if (!indents.length || indent >= indents.at(-1)! + 2) indents.push(indent);
      const depth = Math.min(indents.length - 1, 3);
      const last = out.at(-1);
      let list = last?.kind === "list" && last.ordered === ordered && last.depth === depth && (!ordered || n === last.start || n === last.start + last.items.length) ? last : null;
      if (!list) { list = { kind: "list", ordered, start: n, depth, items: [] }; out.push(list); }
      const { items } = list;
      open = { lines: [point[3]!], put: (spans) => items.push(spans) };
      continue;
    }
    if (open) { (open as { lines: string[] }).lines.push(out.at(-1)?.kind === "list" ? line.trim() : line); continue; }
    indents = [];
    open = { lines: [line], put: (spans) => out.push({ kind: "text", spans }) };
  }
  close();
  return out;
}
