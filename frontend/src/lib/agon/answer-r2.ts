/// How an answer made of named fields reads on its card: the answer itself first, then its details.

export type AnswerRow = { label: string; value: string };
const LEAD = ["answer", "summary", "result"];

/// Takes the field that is the answer out of the rows. A long or structured one stays a row.
export function splitLead(rows: readonly AnswerRow[]): { lead: string | null; rest: AnswerRow[] } {
  for (const key of LEAD) {
    const at = rows.findIndex((r) => r.label.toLowerCase() === key);
    const value = at < 0 ? "" : rows[at]!.value.trim();
    if (value && value.length <= 280 && !/^[[{]/.test(value)) return { lead: value, rest: rows.filter((_, i) => i !== at) };
  }
  return { lead: null, rest: [...rows] };
}

/// "readAt" and "read_at" read "Read at"; a name in capitals such as "USD" is kept.
export function fieldLabel(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  if (!words) return name;
  const plain = words.split(/\s+/).map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/// A field's value by what it is: an https link, an exact time, structured data, or plain words.
export type FieldValue = { kind: "link"; url: string; text: string } | { kind: "data"; text: string } | { kind: "text"; text: string };
export function fieldValue(value: string): FieldValue {
  const v = value.trim();
  if (/^https:\/\/\S+$/.test(v)) {
    try {
      const u = new URL(v);
      return { kind: "link", url: v, text: `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}` };
    } catch { /* not a link after all */ }
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(v) && !Number.isNaN(Date.parse(v))) {
    const d = new Date(v);
    return { kind: "text", text: `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, ${d.toISOString().slice(11, 16)} UTC` };
  }
  return isData(v) ? { kind: "data", text: value } : { kind: "text", text: value };
}

/// JSON is shown as it was sent, in a fixed-width face; words are not.
export function isData(text: string): boolean {
  if (!/^\s*[[{]/.test(text)) return false;
  try { JSON.parse(text); return true; } catch { return false; }
}
