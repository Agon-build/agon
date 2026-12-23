import { useMemo, type ReactNode } from "react";

import { formatReply, type Block, type Span } from "@/lib/agon/reply-format";

const CODE = "rounded-[6px] bg-canvas px-1.5 py-0.5 font-mono text-[0.88em]";

const Spans = ({ of }: { of: Span[] }) => of.map((s, i): ReactNode => {
  if (!s.bold && !s.italic && !s.code) return s.text;
  let node: ReactNode = s.code ? <code className={CODE}>{s.text}</code> : s.text;
  if (s.italic) node = <em>{node}</em>;
  return s.bold ? <strong key={i} className="font-semibold">{node}</strong> : <span key={i}>{node}</span>;
});

function Part({ b }: { b: Block }) {
  switch (b.kind) {
    // The page's own title is the h1, so the reply's headings start one level down.
    case "heading": return b.level <= 2
      ? <h2 dir="auto" className="pt-2 text-[20px] font-bold leading-[26px] first:pt-0"><Spans of={b.spans} /></h2>
      : <h3 dir="auto" className="pt-1 font-bold first:pt-0"><Spans of={b.spans} /></h3>;
    case "list": {
      const List = b.ordered ? "ol" : "ul";
      return (
        <List start={b.ordered && b.start !== 1 ? b.start : undefined} style={{ marginInlineStart: b.depth * 20 }} className={`${b.ordered ? "list-decimal" : "list-disc"} space-y-1 ps-6 marker:text-[color:var(--r2-muted)]`}>
          {b.items.map((s, i) => <li key={i} dir="auto" className="whitespace-pre-wrap"><Spans of={s} /></li>)}
        </List>
      );
    }
    case "code": return <pre tabIndex={0} role="region" aria-label="Code" dir="ltr" className="overflow-x-auto rounded-[12px] border border-[color:var(--r2-stroke)] p-4 font-mono text-[14px] leading-[22px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{b.text}</pre>;
    case "table": return (
      <div tabIndex={0} role="region" aria-label="Table" className="relative overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">
        <table className="w-full border-collapse [overflow-wrap:normal] text-start text-[15px] leading-[22px]">
          <thead><tr>{b.head.map((c, i) => <th key={i} scope="col" dir="auto" className="border-b border-[color:var(--r2-stroke)] py-2 pe-4 text-start font-semibold"><Spans of={c} /></th>)}</tr></thead>
          <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} dir="auto" className="min-w-24 border-b border-[color:var(--r2-stroke)] py-2 pe-4 align-top"><Spans of={c} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    );
    case "quote": return <blockquote dir="auto" className="whitespace-pre-wrap border-s-2 border-[color:var(--r2-stroke)] ps-4 text-[color:var(--r2-muted)]"><Spans of={b.spans} /></blockquote>;
    case "rule": return <hr className="border-[color:var(--r2-stroke)]" />;
    case "text": return <p dir="auto" className="whitespace-pre-wrap"><Spans of={b.spans} /></p>;
  }
}

/// A model's reply, drawn. An address in it is shown in full and is never a link.
export function ReplyText({ text }: { text: string }) {
  const blocks = useMemo(() => formatReply(text), [text]);
  return (
    <div className="space-y-4 break-words [&>:is(ol,ul)+:is(ol,ul)]:!mt-1 rounded-[20px] bg-[color:var(--r2-soft)] p-5 text-[17px] leading-[26px] text-ink [overflow-wrap:anywhere]">
      {blocks.map((b, i) => <Part key={i} b={b} />)}
    </div>
  );
}
