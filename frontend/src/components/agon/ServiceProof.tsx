import type { ReactNode } from "react";

import { R2Copy, R2Notice } from "@/components/r2/ui";
import { checkedLine, fileHref, fileNotice, recordLine } from "@/lib/agon/proof-view";
import type { AgonListing } from "@/lib/agon/types";
import type { ManifestProof } from "@/lib/agon/verify";

const LINK = "inline-flex min-h-11 items-center rounded-[12px] text-[15px] font-semibold text-[color:var(--r2-action)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]";

/// The public record behind a listing, and whether its service file still matches it.
export function ServiceProof({ listing, proof, reading, explorerUrl, agentRegister }: {
  listing: AgonListing; proof: ManifestProof; reading: boolean; explorerUrl: string; agentRegister: string | null;
}) {
  const notice = fileNotice(reading && proof.state === "unavailable" ? "checking" : proof.state);
  const file = fileHref(listing.manifest.uri);
  const address = (value: string) => `${explorerUrl}/address/${value}`;

  return (
    <div className="pb-2">
      <div role="status"><R2Notice tone={notice.tone} title={notice.title}>{notice.body}</R2Notice></div>
      <dl className="mt-2">
        <Fact label="Checked by Agon">{checkedLine(listing)}</Fact>
        <Fact label="Recorded at">{recordLine(listing)}</Fact>
        <Code label="Fingerprint on record" value={listing.manifest.hash} />
        {proof.state === "mismatch" ? <Code label="Fingerprint of the file now" value={proof.recomputedHash} /> : null}
        <Code label="Published by" value={listing.providerSnapshot} href={address(listing.providerSnapshot)} />
        <Code label="Listing register" value={listing.serviceRegistry} href={address(listing.serviceRegistry)} />
        {agentRegister ? <Code label="Agent register" value={agentRegister} href={address(agentRegister)} /> : null}
      </dl>
      <div className="mt-2 flex flex-wrap gap-x-6">
        <Outside href={`${explorerUrl}/tx/${listing.provenance.sourceTxHash}`}>See the public record</Outside>
        {file ? <Outside href={file}>Open the service file</Outside> : null}
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-b border-[color:var(--r2-edge)] py-3">
      <dt className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{label}</dt>
      <dd className="r2-num mt-0.5 text-[15px] font-medium leading-[22px] text-ink">{children}</dd>
    </div>
  );
}

/// A long code with its own copy button; an address also opens its public page.
function Code({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b border-[color:var(--r2-edge)] py-2">
      <dt className="text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{label}</dt>
      <dd className="col-start-1 min-w-0 break-all font-mono text-[13px] leading-[20px] text-ink">
        {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="inline-block min-h-11 py-1 text-[color:var(--r2-action)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{value}<span className="sr-only">, opens in a new tab</span></a> : value}
      </dd>
      <dd className="col-start-2 row-span-2 row-start-1"><R2Copy text={value} what={label.toLowerCase()} /></dd>
    </div>
  );
}

function Outside({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>{children} <span aria-hidden className="ml-1">↗</span><span className="sr-only">, opens in a new tab</span></a>;
}
