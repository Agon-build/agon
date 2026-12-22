"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";

import { LoginButton } from "@/components/pengu/LoginButton";
import { Arrow, R2Button, R2Line, R2Notice, R2Page } from "@/components/r2/ui";
import { TopNav } from "@/components/redesign/TopNav";
import { useAuth } from "@/hooks/useAuth";
import { decideConnect, getConnectRequest, type ConnectRequest } from "@/lib/agon/connect-api";
import { LEVELS, needsTerms, type ConnectLevel } from "@/lib/agon/connect-view";
import { getTerms, StageApiError, type WalletTerms } from "@/lib/agon/stage";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/// R2 key permission (frames 41:4449 dark, 38:3009 light).
export function ConnectClient() {
  const id = useSearchParams()?.get("request") ?? "";
  const { me, loading } = useAuth();
  const [request, setRequest] = useState<ConnectRequest | null>(null);
  const [terms, setTerms] = useState<WalletTerms | null>(null);
  const [level, setLevel] = useState<ConnectLevel>("read");
  const [state, setState] = useState<"loading" | "ready" | "expired" | "working" | "done">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!me || !id) { if (!id) setState("expired"); return; }
    let active = true;
    getConnectRequest(id)
      .then((r) => { if (!active) return; setRequest(r); setLevel(r.level); setState("ready"); })
      .catch(() => { if (active) setState("expired"); });
    return () => { active = false; };
  }, [me, id]);

  const showTerms = request ? needsTerms(level, request.termsAccepted) : false;
  useEffect(() => {
    if (showTerms && !terms) getTerms().then(setTerms).catch(() => setError("Agon could not load the wallet terms. Try again."));
  }, [showTerms, terms]);

  async function decide(approve: boolean) {
    setState("working");
    setError(null);
    try {
      const out = await decideConnect(id, { approve, level, ...(approve && showTerms && terms ? { acceptTerms: true, termsVersion: terms.version } : {}) });
      setState("done");
      window.location.assign(out.redirectTo);
    } catch (e) {
      const code = e instanceof StageApiError ? e.code : "";
      if (code === "request_expired") setState("expired");
      else { setState("ready"); setError(code === "terms_required" ? "Accept the wallet terms to give this agent spending access." : "That did not go through. Try again."); }
    }
  }

  const back = { href: "/account#access", label: "Back to Connected apps" };
  const frame = (props: { title: string; subtitle?: ReactNode }, children: ReactNode) => (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav />
      <main><R2Page {...props} back={back}>{children}</R2Page></main>
    </div>
  );

  if (state === "expired") return frame({ title: "This request expired" }, (
    <>
      <R2Notice tone="attention" role="status" title="No access was given">Start the connection again from your agent.</R2Notice>
      <div className="mt-6"><R2Button href="/account#access">Go to Connected apps <Arrow /></R2Button></div>
    </>
  ));
  if (!me) return frame({ title: "Sign in to connect", subtitle: "An agent is asking to use your account." }, (
    loading ? <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Checking your session</p> : <LoginButton variant="r2" />
  ));
  if (!request) return frame({ title: "Review access" }, <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">Loading the request</p>);

  const chosen = LEVELS.find((l) => l.level === level);
  const working = state === "working" || state === "done";
  return frame({ title: "Review access", subtitle: <span className="break-words">{request.clientName} · {chosen?.label} access</span> }, (
    <>
      {!request.verified ? (
        <div className="mb-4"><R2Notice tone="error" title="Unverified app">Allow this only if you just started it from your own agent.</R2Notice></div>
      ) : null}
      <R2Notice tone="attention" role="status" title="What the app can do">
        {chosen?.detail}{level === "read" ? " This does not allow spending." : ""}
      </R2Notice>

      <fieldset className="mt-6" disabled={working}>
        <legend className="text-[17px] font-semibold leading-[24px] text-ink">Choose its access</legend>
        <div className="mt-2">
          {LEVELS.map((l) => (
            <label key={l.level} className="flex min-h-[52px] cursor-pointer items-center gap-4 border-b border-[color:var(--r2-edge)] text-[16px] font-medium text-ink">
              <input type="radio" name="level" checked={level === l.level} onChange={() => setLevel(l.level)} className="size-5 shrink-0 accent-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]" />
              <span>{l.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <dl className="mt-4">
        {request.verified ? <R2Line label="Published by" value={<span className="break-all">{request.clientHost}</span>} /> : null}
        <R2Line label="Acting for" value={short(me.address)} />
        <R2Line label="Goes back to" value={<span className="break-all">{request.redirectHost}</span>} />
      </dl>

      {showTerms ? (
        <div className="mt-4">
          <R2Notice tone="waiting" title="Your agent wallet">
            <ul className="list-disc space-y-1 pl-5">{(terms?.lines ?? []).map((line) => <li key={line}>{line}</li>)}</ul>
            <p className="mt-3">Allowing this access accepts these terms.</p>
          </R2Notice>
        </div>
      ) : null}
      {error ? <p role="alert" className="mt-4 text-[15px] leading-[22px] text-[color:var(--r2-error)]">{error}</p> : null}
      <div className="mt-6 grid gap-2">
        <R2Button onClick={() => void decide(true)} busy={working} disabled={showTerms && !terms}>{working ? "Working" : <>Allow access <Arrow /></>}</R2Button>
        <R2Button variant="text" onClick={() => void decide(false)} disabled={working}>Decline request</R2Button>
      </div>
      <p className="mt-4 text-center text-[13px] leading-[18px] text-[color:var(--r2-muted)]">You can disconnect it any time in Account.</p>
    </>
  ));
}
