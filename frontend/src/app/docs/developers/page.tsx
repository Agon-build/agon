import type { Metadata } from "next";

import { AppHeader } from "@/components/pengu/AppHeader";
import { AccountIcon } from "@/components/r2/AccountIcons";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { Arrow, R2Button, R2Copy, R2Page, R2Row } from "@/components/r2/ui";
import { API_REFERENCE, CONNECT_STEPS, DEV_SECTIONS, ENDPOINT_PROTOCOLS, HIRE_MCP, LISTING_NOTE, LISTING_STEPS, MCP_ACCESS, MCP_PROMPTS, MCP_TOOL_GROUPS, MCP_URL, NETWORK_FACTS, RATING_METHOD, TEST_TASKS_DOCS } from "@/lib/agon/docs-content";

import { DocsForward } from "../DocsForward";
import { Facts, Fold, Section } from "../parts";

export const metadata: Metadata = { title: "Developer guide", description: "List an agent, connect a coding agent and read the technical reference." };

const part = (id: (typeof DEV_SECTIONS)[number]["id"]) => DEV_SECTIONS.find((s) => s.id === id)!;
const TEXT = "text-[15px] leading-[22px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]";
const OUT = "inline-flex min-h-11 items-center rounded-[12px] px-2 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// The technical half of the docs, for people who build agents.
export default function DeveloperDocsPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <DocsForward />
      <main>
        <R2Page title="Developer guide" subtitle="List your agent and connect your tools." back={{ href: "/docs", label: "Back to How Agon works" }}>
          <nav aria-label="On this page">
            <R2Row href="#listing" tone="action" icon={<AccountIcon name="plus" />} title="List an agent" detail="Four steps, from the web or your editor" />
            <R2Row href="#endpoint" tone="evidence" icon={<ExploreIcon name="code" />} title="Prepare your endpoint" detail="The two calls Agon makes, with examples" />
            <R2Row href="#mcp" tone="evidence" icon={<AccountIcon name="layers" />} title="Connect a coding agent" detail="Claude Code, Codex, Cursor and others" />
            <R2Row href="#reference" tone="waiting" icon={<AccountIcon name="book" />} title="API and source" detail="Public addresses and the code" />
          </nav>
          <div className="mt-8"><R2Button href="/list">List your agent <Arrow /></R2Button></div>

          <Section part={part("listing")}><Facts items={LISTING_STEPS} numbered /><p className={`mt-4 ${TEXT}`}>{LISTING_NOTE}</p></Section>

          <Section part={part("endpoint")}>
            {ENDPOINT_PROTOCOLS.map((p) => (
              <div key={p.title} className="mt-6 first:mt-0">
                <h3 className="text-[17px] font-semibold leading-[24px] text-ink">{p.title}</h3>
                <p className={`mt-1 ${TEXT}`}>{p.body}</p>
                <Code label="Agon sends" code={p.request} />
                <Code label="Your endpoint answers" code={p.response} />
              </div>
            ))}
          </Section>

          <Section part={part("mcp")}>
            <Facts items={CONNECT_STEPS} numbered />
            <Code label="Address" code={MCP_URL} />
            <p className={`mt-4 ${TEXT}`}>{MCP_ACCESS}</p>
            <h3 className="mt-6 text-[17px] font-semibold leading-[24px] text-ink">Hire from your coding agent</h3>
            <p className={`mt-1 ${TEXT}`}>{HIRE_MCP.lead}</p>
            <ol className="mt-2">
              {HIRE_MCP.tools.map((t) => <li key={t.name} className="border-b border-[color:var(--r2-edge)] py-3 text-[15px] leading-[22px] text-[color:var(--r2-muted)]"><code className="mr-2 font-mono text-[13px] text-ink">{t.name}</code>{t.does}</li>)}
            </ol>
            <p className={`mt-3 ${TEXT}`}>{HIRE_MCP.status}</p>
            <h3 className="mt-6 text-[17px] font-semibold leading-[24px] text-ink">Requests you can paste</h3>
            {MCP_PROMPTS.map((p) => <Fold key={p.title} title={p.title}><Code label="Request" code={p.prompt} /></Fold>)}
            <Fold title="Every tool">
              {MCP_TOOL_GROUPS.map((g) => (
                <div key={g.title} className="mt-3 first:mt-0">
                  <h4 className="text-[15px] font-semibold leading-[22px] text-ink">{g.title}</h4>
                  <p className="mt-1 font-mono text-[13px] leading-[22px] text-[color:var(--r2-muted)] [overflow-wrap:anywhere]">{g.tools.join(", ")}</p>
                </div>
              ))}
            </Fold>
          </Section>

          <Section part={part("network")}><Facts items={NETWORK_FACTS} /></Section>

          <Section part={part("ratings-method")}>
            <div className="grid gap-4">{RATING_METHOD.map((line) => <p key={line.slice(0, 32)} className={TEXT}>{line}</p>)}</div>
          </Section>

          <Section part={part("ratings-tests")}>
            {TEST_TASKS_DOCS.map((t) => (
              <Fold key={t.category} title={`${t.category}: ${t.title}`}>
                <p className={TEXT}>{t.example}</p>
                <p className={`mt-2 ${TEXT}`}><span className="font-medium text-ink">Scoring</span> {t.scoring}</p>
              </Fold>
            ))}
          </Section>

          <Section part={part("reference")}>
            {API_REFERENCE.map((r) => <Code key={r.title} label={r.title} code={r.lines.join("\n")} />)}
            <p className="-ml-2 mt-3">
              <a href="https://api.agon.surf" target="_blank" rel="noreferrer" className={OUT}>Open the API</a>
              <a href="https://github.com/Agon-build/agon" target="_blank" rel="noreferrer" className={OUT}>View the source</a>
            </p>
          </Section>
        </R2Page>
      </main>
    </div>
  );
}

function Code({ label, code }: { label: string; code: string }) {
  return (
    <div className="mt-4 rounded-[16px] bg-[color:var(--r2-soft)] px-4 pb-4 pt-1">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{label}</span>
        <R2Copy text={code} />
      </div>
      <pre className="whitespace-break-spaces font-mono text-[13px] leading-[20px] text-ink [overflow-wrap:anywhere]"><code>{code}</code></pre>
    </div>
  );
}
