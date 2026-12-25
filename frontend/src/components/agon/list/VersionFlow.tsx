"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { TextField } from "@/components/agon/list/ListFields";
import { AccountIcon } from "@/components/r2/AccountIcons";
import { ExploreIcon, LISTING_ICON } from "@/components/r2/ExploreIcons";
import { Arrow, R2Button, R2Line, R2Notice, R2Page, R2Row, R2Section } from "@/components/r2/ui";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useArcWrite } from "@/hooks/useArcWrite";
import { useAuth } from "@/hooks/useAuth";
import { useMoney } from "@/hooks/useMoney";
import { AGON_SERVICE_REGISTRY, agonServiceRegistryAbi } from "@/lib/agon/abi";
import { presentListing } from "@/lib/agon/catalog";
import { AgonApiError, confirmAgonOperation, getListing, inspectManifest, publishListingVersion } from "@/lib/agon/client";
import type { AgonListing, PaymentRail } from "@/lib/agon/types";
import { confirmFailure, fileLinkProblem, listingIdProblem, nextVersion, publishErrorText, railOf, readPending, receiptPending, versionProblem, type PendingVersion } from "@/lib/agon/version-flow";

const PENDING_KEY = "agon:listing-version:pending-confirmation";
const TITLE_ID = "version-title";
const LISTINGS = { href: "/account#listings", label: "Back to My listings" };
const RECEIPT_TRIES = 10;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Checked = { listing: AgonListing; uri: string; hash: string; rail: PaymentRail; name: string; description: string; price: string | null };
type Problem = { title: string; text: string };

function savePending(p: PendingVersion | null) {
  try { if (p) sessionStorage.setItem(PENDING_KEY, JSON.stringify(p)); else sessionStorage.removeItem(PENDING_KEY); } catch { /* the page still holds it */ }
}

/// Publish a new version of a listing whose service file its owner hosts. Listings made with
/// Agon's own form are updated at /list?update= instead.
export function VersionFlow() {
  const params = useSearchParams();
  const { me } = useAuth();
  const { network, networkKey } = useAgonNetwork();
  const { show } = useMoney();
  const { writeContractAsync, signerAddress } = useArcWrite();
  const connected = networkKey === "arc-testnet";

  const [listingId, setListingId] = useState(params.get("listingId") ?? "");
  const [link, setLink] = useState(params.get("manifestUri") ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<"check" | "publish" | "confirm" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [pending, setPending] = useState<PendingVersion | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [done, setDone] = useState<{ txHash: string | null; reference: string | null; version: string | null } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  // Pick up a transaction this tab already sent, or one named in the address.
  useEffect(() => {
    const named = readPending({ operationId: params.get("operationId"), txHash: params.get("txHash"), listingId: params.get("listingId") });
    let stored: PendingVersion | null = null;
    try { stored = readPending(JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null")); } catch { /* unreadable: nothing to resume */ }
    const found = named ?? stored;
    if (found) { setPending(found); savePending(found); }
  }, []);

  // Each screen opens at its heading.
  const screen = done ? "done" : pending ? "sent" : "form";
  const shown = useRef(screen);
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    window.scrollTo(0, 0);
    document.getElementById(TITLE_ID)?.focus({ preventScroll: true });
  }, [screen]);

  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setChecked(null); setProblem(null); };
  const idError = tried ? listingIdProblem(listingId) ?? undefined : undefined;
  const linkError = tried ? fileLinkProblem(link) ?? undefined : undefined;
  const txHref = (hash: string) => `${network.explorerUrl.replace(/\/$/, "")}/tx/${hash}`;

  async function check() {
    setTried(true);
    if (listingIdProblem(listingId) || fileLinkProblem(link)) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setBusy("check");
    setProblem(null);
    setChecked(null);
    const uri = link.trim();
    try {
      const [listing, file] = await Promise.all([
        getListing(`${network.chainId}:${AGON_SERVICE_REGISTRY.toLowerCase()}:${listingId.trim()}`, networkKey)
          .catch((e) => { throw { title: e instanceof AgonApiError && e.status === 404 ? "No listing has this number" : "Your listing did not load", text: e instanceof AgonApiError && e.status === 404 ? "Check the number on your agent's page." : "Nothing has changed. Try again in a moment." } satisfies Problem; }),
        inspectManifest(uri, networkKey)
          .catch((e) => { throw { title: "The file could not be read", text: e instanceof AgonApiError ? e.message : "Check the link, then try again." } satisfies Problem; }),
      ]);
      if (!file.validation.ok) throw { title: "The file has a mistake", text: file.validation.message } satisfies Problem;
      const wrong = versionProblem(listing, file.body, signerAddress);
      if (wrong) throw wrong;
      const view = presentListing({ ...listing, manifest: { ...listing.manifest, body: file.body } });
      if (live.current) setChecked({ listing, uri, hash: file.manifestHash, rail: railOf(file.body)!, name: view.name, description: view.description, price: view.amountUSDC });
    } catch (e) {
      const p = e as Partial<Problem>;
      if (live.current) setProblem(p.title && p.text ? { title: p.title, text: p.text } : { title: "The check did not finish", text: "Nothing has changed. Try again." });
    } finally {
      if (live.current) setBusy(null);
    }
  }

  async function confirm(sent: PendingVersion) {
    setBusy("confirm");
    setProblem(null);
    setMismatch(false);
    try {
      let out;
      for (let i = 0; ; i += 1) {
        try { out = await confirmAgonOperation(sent.operationId, sent.txHash, signerAddress); break; } catch (e) {
          if (!receiptPending(e) || i + 1 >= RECEIPT_TRIES || !live.current) throw e;
          await wait(2_000);
        }
      }
      savePending(null);
      if (live.current) { setDone({ txHash: out.txHash ?? sent.txHash, reference: out.resultReference ?? checked?.listing.id ?? null, version: checked ? nextVersion(checked.listing) : null }); setPending(null); }
    } catch (e) {
      const failure = confirmFailure(e);
      if (failure.kind === "failed") { savePending(null); if (live.current) { setPending(null); setChecked(null); } }
      if (live.current) { setMismatch(failure.kind === "mismatch"); setProblem({ title: failure.kind === "wait" ? "Not confirmed yet" : failure.kind === "failed" ? "The transaction failed" : "Not your transaction", text: failure.text }); }
    } finally {
      if (live.current) setBusy(null);
    }
  }

  async function publish(c: Checked) {
    if (busy) return;
    if (!signerAddress) { setProblem({ title: "No wallet is connected", text: "Connect the wallet that owns this agent, then publish." }); return; }
    setBusy("publish");
    setProblem(null);
    let sent: PendingVersion;
    try {
      const operation = await publishListingVersion(c.listing.listingId, { chainId: String(network.chainId), manifestHash: c.hash, manifestUri: c.uri, paymentRail: c.rail }, signerAddress);
      if (operation.state === "confirmed") {
        setDone({ txHash: operation.txHash ?? null, reference: operation.resultReference ?? c.listing.id, version: nextVersion(c.listing) });
        setBusy(null);
        return;
      }
      if (operation.transaction.to.toLowerCase() !== AGON_SERVICE_REGISTRY.toLowerCase()) throw new AgonApiError("validation_failed", "The request did not match Agon's registry. Nothing was published.", 422);
      const txHash = await writeContractAsync({
        address: AGON_SERVICE_REGISTRY, abi: agonServiceRegistryAbi, functionName: "publishVersion",
        args: [BigInt(c.listing.listingId), c.hash as `0x${string}`, c.uri, c.rail === "X402" ? 0 : 1], refId: operation.operationId,
      });
      // Kept from the moment it is sent, so a slow confirmation never leads to a second transaction.
      sent = { operationId: operation.operationId, txHash, listingId: c.listing.listingId };
      savePending(sent);
    } catch (e) {
      if (live.current) { setProblem({ title: "Not published", text: publishErrorText(e) }); setBusy(null); }
      return;
    }
    if (live.current) setPending(sent);
    await confirm(sent);
  }

  function restart() {
    savePending(null);
    setPending(null); setDone(null); setChecked(null); setProblem(null); setMismatch(false); setTried(false); setLink("");
  }

  const tag = connected ? "Test money" : "Real money";
  const alert = problem ? <div className="mb-6"><R2Notice tone="error" role="alert" title={problem.title}><p className="break-words">{problem.text}</p></R2Notice></div> : null;

  if (!me) return <R2Page title="Publish a new version" back={LISTINGS}><p role="status" className="text-[15px] leading-[22px] text-[color:var(--r2-muted)]">Loading</p></R2Page>;

  if (done) return (
    <R2Page titleId={TITLE_ID} title={done.version ? `Version ${done.version} is published` : "Your version is published"} tag={tag} back={LISTINGS}>
      <R2Notice tone="ok" role="status" title="Your version is confirmed">Agon checks the new version before it shows as Verified.</R2Notice>
      <div className="mt-8 grid gap-2">
        {done.reference ? <R2Button href={`/agents/${encodeURIComponent(done.reference)}`}>View your agent <Arrow /></R2Button> : null}
        {done.txHash ? <Outside href={txHref(done.txHash)}>Technical details</Outside> : null}
        <R2Button variant="text" onClick={restart}>Publish another version</R2Button>
      </div>
    </R2Page>
  );

  if (pending) return (
    <R2Page titleId={TITLE_ID} title="Your version was sent" subtitle={pending.listingId ? `Listing ${pending.listingId}` : undefined} tag={tag} back={LISTINGS}>
      {alert}
      {busy === "confirm" ? <R2Notice tone="waiting" role="status" title="Confirming">This usually takes a few seconds.</R2Notice>
        : !problem ? <R2Notice tone="attention" title="Finish this one first">It was sent but not confirmed on Agon.</R2Notice> : null}
      <div className="mt-8 grid gap-2">
        {mismatch ? <R2Button onClick={restart}>Start again <Arrow /></R2Button>
          : <R2Button busy={busy !== null} disabled={!connected} onClick={() => void confirm(pending)}>{busy ? "Checking" : "Check again"}</R2Button>}
        <Outside href={txHref(pending.txHash)}>Technical details</Outside>
      </div>
    </R2Page>
  );

  return (
    <R2Page titleId={TITLE_ID} title="Publish a new version" subtitle="For agents with their own hosted service file." tag={tag} back={LISTINGS}>
      {!connected ? <div className="mb-6"><R2Notice tone="attention" title="Not available here yet">You can check a file here, but not publish it.</R2Notice></div> : null}
      {alert}
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) void check(); }}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <TextField label="Listing number" value={listingId} onChange={edit(setListingId)} inputMode="numeric" readOnly={busy !== null} error={idError} />
          <TextField label="Service file link" value={link} onChange={edit(setLink)} inputMode="url" placeholder="https://" readOnly={busy !== null} hint="Update the file on your host first." error={linkError} />
        </div>
        {!checked ? <div className="mt-6"><R2Button type="submit" busy={busy !== null}>{busy === "check" ? "Checking the file" : <>Check the file <Arrow /></>}</R2Button></div> : null}
      </form>
      {checked ? (
        <R2Section id="version-review" title="Review the change">
          <R2Row icon={<ExploreIcon name={LISTING_ICON[checked.listing.category] ?? "briefcase"} />} tone="evidence" title={checked.name} detail={<span className="line-clamp-3">{checked.description}</span>} />
          <dl className="mt-4">
            <R2Line label="Version" value={`${checked.listing.version} to ${nextVersion(checked.listing)}`} />
            <R2Line label="Price per call" value={checked.price ? `${show(checked.price)} ${connected ? "test money" : "real money"}` : "Not given"} />
            <R2Line label="Payment" value={checked.rail === "X402" ? "Paid per call" : "Held in escrow"} />
            <R2Line label="Listing fee" value="Paid from your wallet" />
          </dl>
          <details className="mt-2">
            <summary className="flex min-h-11 cursor-pointer items-center rounded-[12px] text-[15px] font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">File fingerprint</summary>
            <p className="break-all font-mono text-[13px] leading-[18px] text-[color:var(--r2-muted)]">{checked.hash}</p>
          </details>
          <div className="mt-6 grid gap-2">
            <R2Button busy={busy !== null} disabled={!connected} onClick={() => void publish(checked)}>{busy === "publish" ? "Publishing" : `Publish version ${nextVersion(checked.listing)}`}</R2Button>
            <R2Button variant="text" disabled={busy !== null} onClick={() => void check()}>Check the file again</R2Button>
          </div>
        </R2Section>
      ) : null}
      <R2Section id="version-other" title="Listed with Agon's form?">
        <R2Row href="/account#listings" icon={<AccountIcon name="grid" />} title="Update it from My listings" detail="No service file needed" />
      </R2Section>
    </R2Page>
  );
}

function Outside({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-full items-center justify-center rounded-[12px] px-4 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{children}<span className="sr-only"> (opens in a new tab)</span></a>;
}
