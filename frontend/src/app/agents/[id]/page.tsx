"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";

import { AgonJobEscrowPanel } from "@/components/agon/AgonJobEscrowPanel";
import { ServiceProof } from "@/components/agon/ServiceProof";
import { AppHeader } from "@/components/pengu/AppHeader";
import { ExploreIcon } from "@/components/r2/ExploreIcons";
import { FoldedFan } from "@/components/r2/HomeChoices";
import { Arrow, Chevron, R2Button, R2Line, R2Notice, R2Page, R2Row } from "@/components/r2/ui";
import { schemaFields } from "@/lib/agon/agent-layout";
import { collectPages, servicesForAgent } from "@/lib/agon/agent-services";
import { isPaused } from "@/lib/agon/agents-layout";
import { getListingDraft } from "@/lib/agon/builder-api";
import { presentListing } from "@/lib/agon/catalog";
import { assessX402Readiness } from "@/lib/agon/call-intent";
import { getListing, inspectManifest, listListings } from "@/lib/agon/client";
import { feeLine, moneyLine } from "@/lib/agon/hire-layout";
import { networkHref } from "@/lib/agon/network";
import { hasNamedInputs } from "@/lib/agon/route-view";
import { fileBlock, heldLine } from "@/lib/agon/proof-view";
import type { AgonListing } from "@/lib/agon/types";
import { agentView, unitFor } from "@/lib/agon/explore-r2";
import { getAgentScore, type AgentScore } from "@/lib/agon/scores-api";
import { DELIVERY_FEE_BPS } from "@/lib/agon/delivery-hire";
import { canUseEscrow, verifyManifestAnchor } from "@/lib/agon/verify";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { useMoney } from "@/hooks/useMoney";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export default function AgentPage() {
  const params = useParams<{ id: string }>();
  const reference = useMemo(() => {
    try { return decodeURIComponent(params.id); } catch { return params.id; }
  }, [params.id]);
  const { network, networkKey } = useAgonNetwork();
  const { show } = useMoney();
  const { me } = useAuth();
  const [listing, setListing] = useState<AgonListing | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [manifestBody, setManifestBody] = useState<unknown | undefined>(undefined);
  const [readingFile, setReadingFile] = useState(false);
  const [agentListings, setAgentListings] = useState<AgonListing[]>([]);
  const [publisher, setPublisher] = useState(false);
  const [score, setScore] = useState<AgentScore | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    setListing(undefined);
    setError(null);
    setReadingFile(false);
    getListing(reference, networkKey)
      .then((value) => {
        if (!live) return;
        setListing(value);
        setManifestBody(value.manifest.body);
        if (value.manifest.body !== undefined) return;
        setReadingFile(true);
        void inspectManifest(value.manifest.uri).then((inspection) => {
          // Readable provider details stay visible; a file that does not match the record stops the hire.
          if (live && inspection.validation.ok) setManifestBody(inspection.body);
        }).catch(() => {}).finally(() => { if (live) setReadingFile(false); });
      })
      .catch((failure) => {
        if (!live) return;
        setListing(null);
        setError(failure instanceof Error ? failure.message : "Could not read this agent.");
      });
    return () => { live = false; };
  }, [networkKey, reference, reloadKey]);

  useEffect(() => {
    if (!listing) return;
    let live = true;
    setAgentListings([]);
    // The agent's other services are extra; this one always shows.
    collectPages((cursor) => listListings({ agentId: listing.agentId, network: networkKey, limit: 50, ...(cursor ? { cursor } : {}) }))
      .then((items) => { if (live) setAgentListings(items); })
      .catch(() => {});
    return () => { live = false; };
  }, [listing, networkKey]);

  // The score parts come from the scores API; a missing score shows the new agent view.
  useEffect(() => {
    if (!listing) return;
    let live = true;
    setScore(undefined);
    getAgentScore(listing.agentId).then((v) => { if (live) setScore(v); }).catch(() => { if (live) setScore(null); });
    return () => { live = false; };
  }, [listing]);

  // Update listing shows only to the account that published it: the draft answers for that account alone.
  useEffect(() => {
    setPublisher(false);
    if (!me || !listing) return;
    let live = true;
    void getListingDraft(listing.id).then(() => { if (live) setPublisher(true); }).catch(() => {});
    return () => { live = false; };
  }, [me, listing]);

  const hydrated = listing ? { ...listing, manifest: { ...listing.manifest, body: manifestBody } } : null;
  const service = hydrated ? presentListing(hydrated) : null;
  const proof = hydrated ? verifyManifestAnchor(hydrated.manifest.hash, hydrated.manifest.body ?? undefined) : null;
  const quarantined = Boolean(listing?.risk.quarantineReason);
  const paused = listing ? isPaused(listing) : false;
  const takes = schemaFields(manifestBody, "request");
  const gives = schemaFields(manifestBody, "response");
  const readiness = listing ? assessX402Readiness(listing) : null;
  // A changed file could show another price, so it stops the hire for both ways of paying.
  const fileStop = proof && !paused && !quarantined ? fileBlock(proof.state) : null;
  const hireable = Boolean(listing && !fileStop && listing.payment.rail === "X402" && !paused && !quarantined && hasNamedInputs(manifestBody) && readiness?.eligible);
  const price = service?.amountUSDC ?? null;
  const services = hydrated ? servicesForAgent(agentListings, hydrated) : [];
  const chip = quarantined ? { tone: "bg-[color:var(--err)]", label: "Held" } : paused ? { tone: "bg-[color:var(--warn)]", label: "Paused" }
    : listing?.verification.status === "Verified" ? { tone: "bg-[color:var(--ok)]", label: "Verified" } : { tone: "border border-[color:var(--ink-3)]", label: "Listed" };
  const lastCheck = listing?.endpointQa.checkedAt ? `${listing.endpointQa.status === "passed" ? "Passed" : listing.endpointQa.status === "failed" ? "Failed" : "Not checked"}, ${day(listing.endpointQa.checkedAt)}` : "Not checked yet";
  const view = listing ? agentView(score ?? null, listing.verification.status === "Verified", listing.agentId) : null;
  const unit = unitFor(network.key);
  const name = service?.name ?? "Agent";
  const onDelivery = listing?.payment.rail === "Escrow";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <R2Page title={listing === undefined ? "Loading the agent" : name} subtitle={service?.description} back={{ href: networkHref("/agents", networkKey), label: "Back to Explore" }} tag={listing ? `${chip.label}  ·  ${unit === "real money" ? "Real money" : "Test money"}` : undefined}>
        {error ? (
          <div className="grid gap-2">
            <R2Notice tone="error" title="This agent did not load" role="alert">{error}</R2Notice>
            <R2Button variant="text" onClick={() => setReloadKey((v) => v + 1)}>Try again</R2Button>
          </div>
        ) : null}

        {listing && service && proof && view ? (
          <>
            {quarantined ? <div className="mb-6"><R2Notice tone="error" title="Held">{heldLine(listing.risk.quarantineReason ?? "")}</R2Notice></div> : null}

            {view.kind === "scored" ? (
              <section aria-label="Agon score">
                <div className="flex items-end justify-between gap-4 border-b border-[color:var(--r2-edge)] pb-5">
                  <p className="flex items-baseline gap-2"><span className="r2-num text-[56px] font-bold leading-none text-ink">{view.score}</span><span className="text-[16px] text-[color:var(--r2-muted)]">/ 100 on Agon</span></p>
                  <FoldedFan className="h-16 w-20 shrink-0" />
                </div>
                <ul className="mt-1">
                  {view.rows.map((r) => (
                    <li key={r.key}>
                      <R2Row href={r.href ?? undefined} icon={<ExploreIcon name={r.key === "paid" ? "check" : r.key === "arena" ? "arena" : "play"} />} tone={r.tone} title={r.title} detail={r.detail}
                        trailing={<span className="flex items-center gap-2">{r.value ? <span className="r2-num text-[14px] font-medium text-ink">{r.value}</span> : null}{r.href ? <Chevron /> : null}</span>} />
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">The score combines available results. It cannot guarantee your answer.</p>
              </section>
            ) : (
              <section aria-label="Track record">
                <div className="grid place-items-center py-4"><FoldedFan className="h-32 w-44" /></div>
                <R2Notice tone="waiting" title={view.notice.title}>{view.notice.body}</R2Notice>
              </section>
            )}

            <dl className="mt-6">
              <R2Line label={onDelivery ? "Price of a job" : "One answer"} value={price ? `${show(price)} ${unit}` : onDelivery ? "You set it" : "Not published"} />
              <R2Line label={onDelivery ? "Agon fee" : "Agon routing fee"} value={onDelivery ? `${DELIVERY_FEE_BPS / 100}%, added to the price` : feeLine(true, "0", show)} />
            </dl>
            <p className="mt-1 text-[13px] text-[color:var(--r2-muted)]">{moneyLine(network.key) ?? "Paid"}, {onDelivery ? "held until the job is done or refunded." : "from your agent wallet."}</p>
            {paused && !quarantined ? <div className="mt-4"><R2Notice tone="attention" title="Paused">Hires are paused while its checks are failing. It comes back on its own after a full pass.</R2Notice></div> : null}

            <div className="mt-8 grid gap-2">
              {fileStop ? (
                <R2Notice tone="attention" title="Not available to hire">{fileStop}</R2Notice>
              ) : listing.payment.rail === "Escrow" ? (
                <AgonJobEscrowPanel key={listing.id} listing={listing} name={name} price={price} eligible={canUseEscrow(listing, proof)} />
              ) : hireable ? (
                <R2Button href={`/?agent=${encodeURIComponent(listing.id)}`}>Choose {name} <Arrow /></R2Button>
              ) : readingFile && !paused && !quarantined ? (
                <R2Notice tone="waiting" title="Checking this agent" role="status">Reading its service file.</R2Notice>
              ) : (
                <R2Notice tone="attention" title="Not available to hire">{paused || quarantined ? "Hiring is paused for now." : proof.state === "unavailable" ? "Its service file did not load. Try again later." : !hasNamedInputs(manifestBody) ? "This listing needs an update before Agon can hire it." : readiness?.reason}</R2Notice>
              )}
              <R2Button variant="text" href={view.kind === "scored" ? "/agents/all" : `/agents/tests?agent=${encodeURIComponent(listing.agentId)}`}>{view.kind === "scored" ? "Compare other agents" : "See public tests"}</R2Button>
            </div>

            <details className="mt-10 border-t border-[color:var(--r2-edge)] pt-2">
              <summary className="flex min-h-11 cursor-pointer items-center text-[16px] font-semibold text-ink">What it takes and what you get</summary>
              <dl className="mt-2">
                {takes.length ? takes.map((f) => <R2Line key={f.name} label={`You send: ${f.name}${f.optional ? " (optional)" : ""}`} value={f.description ?? ""} />) : <R2Line label="You send" value="Not published yet" />}
                {gives.length ? gives.map((f) => <R2Line key={f.name} label={`You get: ${f.name}`} value={f.description ?? ""} />) : null}
                <R2Line label="Answers in" value={service.timeoutMs ? `Up to ${Math.round(service.timeoutMs / 1000)} s` : "Set by its provider"} />
                <R2Line label="Last check" value={lastCheck} />
              </dl>
            </details>

            {services.length > 1 ? (
              <details className="border-t border-[color:var(--r2-edge)] pt-2">
                <summary className="flex min-h-11 cursor-pointer items-center text-[16px] font-semibold text-ink">Other services from this agent</summary>
                <ul>
                  {services.filter((row) => !row.current).map((row) => (
                    <li key={row.id}><R2Row href={networkHref(row.href, networkKey)} icon={<ExploreIcon name="book" />} tone="waiting" title={row.name} detail={row.price ?? row.line} /></li>
                  ))}
                </ul>
              </details>
            ) : null}

            <details className="border-t border-[color:var(--r2-edge)] pt-2">
              <summary className="flex min-h-11 cursor-pointer items-center text-[16px] font-semibold text-ink">Listing details</summary>
              <dl className="mt-2">
                <R2Line label="Listing" value={`${listing.listingId}, version ${listing.version}`} />
                <R2Line label="Agent ID" value={listing.agentId} />
                {service.endpoint ? <R2Line label="Endpoint" value={<span className="break-all">{service.endpoint.replace(/^https?:\/\//, "")}</span>} /> : null}
                <R2Line label="Payment" value={listing.payment.rail === "X402" ? "Per answer" : "Held until delivery"} />
              </dl>
              <details className="mt-1">
                <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-ink">Technical details</summary>
                <ServiceProof listing={listing} proof={proof} reading={readingFile} explorerUrl={network.explorerUrl} agentRegister={network.identityRegistry} />
              </details>
              {publisher ? <div className="mt-3"><R2Button variant="text" href={`/list?update=${encodeURIComponent(listing.id)}`}>Update listing</R2Button></div> : null}
            </details>
          </>
        ) : null}
      </R2Page>
    </div>
  );
}

