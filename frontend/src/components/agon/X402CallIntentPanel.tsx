"use client";

import { useEffect, useMemo, useState } from "react";

import { LoginModal } from "@/components/pengu/LoginModal";
import { X402ExecutionReview } from "@/components/agon/X402ExecutionReview";
import { X402AuthorizationSigner } from "@/components/agon/X402AuthorizationSigner";
import { AreaField, TextField } from "@/components/agon/list/ListFields";
import { StaffButton, StaffCard, StaffDetails, StaffEmpty, StaffError, StaffFacts, StaffTag } from "@/components/admin/ui";
import { shortCode } from "@/lib/admin";
import { useAuth } from "@/hooks/useAuth";
import { AGON_PREVIEW_MODE, approveX402CallIntent, captureX402Quote, prepareX402Authorization, prepareX402CallIntent } from "@/lib/agon/client";
import { assessX402Readiness, buildCallIntentRequest, manifestMethod, newCallIntentKey } from "@/lib/agon/call-intent";
import { formatExecutionTimestamp, formatUSDCBaseUnits } from "@/lib/agon/execution-review";
import type { AgonListing, X402ApprovalView, X402AuthorizationSubmittedView, X402AuthorizationView, X402CallIntentView, X402QuoteView } from "@/lib/agon/types";

type Props = {
  listing: AgonListing;
  defaultAmount: string | null;
  endpointUrl?: string | null;
};

export function X402CallIntentPanel({ listing, defaultAmount, endpointUrl }: Props) {
  const { me } = useAuth();
  const readiness = useMemo(() => assessX402Readiness(listing), [listing]);
  const [loginOpen, setLoginOpen] = useState(false);
  const method = manifestMethod(listing.manifest.body);
  const [input, setInput] = useState("{\n  \n}");
  const [maxAmountUSDC, setMaxAmountUSDC] = useState(defaultAmount ?? "0.01");
  // The price arrives with the service file, after the first render; start the limit at the price.
  const [limitEdited, setLimitEdited] = useState(false);
  useEffect(() => {
    if (defaultAmount && !limitEdited) setMaxAmountUSDC(defaultAmount);
  }, [defaultAmount, limitEdited]);
  const [intent, setIntent] = useState<X402CallIntentView | null>(null);
  const [approval, setApproval] = useState<X402ApprovalView | null>(null);
  const [quote, setQuote] = useState<X402QuoteView | null>(null);
  const [authorization, setAuthorization] = useState<X402AuthorizationView | null>(null);
  const [submittedAuthorization, setSubmittedAuthorization] = useState<X402AuthorizationSubmittedView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    if (me && loginOpen) setLoginOpen(false);
  }, [loginOpen, me]);

  async function prepare() {
    setMessage(null);
    setIntent(null);
    setApproval(null);
    setQuote(null);
    setAuthorization(null);
    setSubmittedAuthorization(null);
    if (!me && !AGON_PREVIEW_MODE) {
      setLoginOpen(true);
      return;
    }
    const key = idempotencyKey || newCallIntentKey();
    setIdempotencyKey(key);
    const request = buildCallIntentRequest(key, method, input, maxAmountUSDC, endpointUrl ?? undefined);
    if ("error" in request) {
      setMessage(request.error);
      return;
    }
    setPreparing(true);
    try {
      setIntent(await prepareX402CallIntent(listing.id, request));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The task was not prepared. Try again.");
    } finally {
      setPreparing(false);
    }
  }

  async function approve() {
    if (!intent || (!me && !AGON_PREVIEW_MODE)) return;
    setMessage(null);
    setPreparing(true);
    try {
      setApproval(await approveX402CallIntent(intent.intentId, { approvedAmountUSDC: intent.maxAmountUSDC }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your limit was not saved. Try again.");
    } finally {
      setPreparing(false);
    }
  }

  async function readQuote() {
    if (!approval || !intent) return;
    setMessage(null);
    setPreparing(true);
    try {
      setQuote(await captureX402Quote(intent.intentId));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The agent's price did not load. Try again.");
    } finally {
      setPreparing(false);
    }
  }

  async function prepareAuthorization() {
    if (!quote || !intent) return;
    setMessage(null);
    setPreparing(true);
    try {
      setAuthorization(await prepareX402Authorization(intent.intentId));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The payment was not prepared. Try again.");
    } finally {
      setPreparing(false);
    }
  }

  return (
    <StaffCard title="Pay per use" note="Nothing is charged until you review and sign." level={3} action={<StaffTag tone={readiness.eligible ? "ok" : "attention"}>{readiness.eligible ? "Ready" : "Not ready"}</StaffTag>}>
      {AGON_PREVIEW_MODE ? <p className="text-[15px] text-[color:var(--r2-attention)]">Sample only. No wallet, payment or agent is contacted.</p> : null}
      {!readiness.eligible ? <StaffEmpty>{readiness.reason}</StaffEmpty> : (
        <>
          <TextField label="The most you will pay, in USDC" inputMode="decimal" value={maxAmountUSDC} onChange={(event) => { setLimitEdited(true); setMaxAmountUSDC(event.target.value); }} />
          <AreaField label="What the agent receives, as JSON" rows={4} spellCheck={false} value={input} onChange={(event) => setInput(event.target.value)} />
          <div>{me || AGON_PREVIEW_MODE
            ? <StaffButton variant={intent ? "secondary" : "primary"} onClick={() => void prepare()} disabled={preparing}>{preparing && !intent ? "Checking" : intent ? "Review again" : "Review task"}</StaffButton>
            : <StaffButton variant="primary" onClick={() => setLoginOpen(true)}>Sign in to go on</StaffButton>}</div>
        </>
      )}
      {message ? <StaffError>{message}</StaffError> : null}
      {intent ? (
        <div className="grid grid-cols-[minmax(0,1fr)] justify-items-stretch gap-4 border-t border-[color:var(--r2-edge)] pt-4">
          <StaffFacts rows={[
            [approval ? "Your limit, saved" : "Your limit", `${approval ? approval.approvedAmountUSDC : intent.maxAmountUSDC} USDC`],
            ...(quote ? quote.accepts.map((option) => ["Agent's price", formatUSDCBaseUnits(option.amount)] as [string, string]).slice(0, 1) : []),
            ...(authorization ? [["To pay", formatUSDCBaseUnits(authorization.payload.message.value)], ["Pay before", formatExecutionTimestamp(authorization.expiresAt)]] as [string, string][] : []),
          ]} />
          <StaffDetails plain title="Exact codes"><StaffFacts rows={[
            ["Task", shortCode(intent.inputHash), intent.inputHash],
            ...(quote ? [["Price", shortCode(quote.quoteHash), quote.quoteHash] as [string, string, string]] : []),
            ...(authorization ? [["Payment", shortCode(authorization.payloadHash), authorization.payloadHash], ["From", shortCode(authorization.payload.message.from), authorization.payload.message.from], ["To", shortCode(authorization.payload.message.to), authorization.payload.message.to]] as [string, string, string][] : []),
            ...(submittedAuthorization ? [["Signature", shortCode(submittedAuthorization.authorizationHash), submittedAuthorization.authorizationHash] as [string, string, string]] : []),
          ]} /></StaffDetails>
          {!approval ? <div><StaffButton variant="primary" onClick={() => void approve()} disabled={preparing}>{preparing ? "Saving" : `Set a limit of ${intent.maxAmountUSDC} USDC`}</StaffButton></div>
            : !quote ? <div><StaffButton variant="primary" onClick={() => void readQuote()} disabled={preparing}>{preparing ? "Checking" : "Get the agent's price"}</StaffButton></div>
              : !authorization ? <div><StaffButton variant="primary" onClick={() => void prepareAuthorization()} disabled={preparing}>{preparing ? "Preparing" : "Review payment"}</StaffButton></div>
                : !submittedAuthorization ? <X402AuthorizationSigner intentId={intent.intentId} authorization={authorization} preview={AGON_PREVIEW_MODE} onSubmitted={setSubmittedAuthorization} />
                  : <X402ExecutionReview intentId={intent.intentId} refreshKey={submittedAuthorization.submittedAt} />}
        </div>
      ) : null}
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </StaffCard>
  );
}
