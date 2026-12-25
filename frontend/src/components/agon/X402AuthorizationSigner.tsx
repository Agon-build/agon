"use client";

import { useState } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount, useChainId, useSignTypedData, useSwitchChain } from "wagmi";

import { submitX402AuthorizationSignature } from "@/lib/agon/client";
import { rememberX402Signature } from "@/lib/agon/signature-memory";
import { getX402SigningGate } from "@/lib/agon/authorization-signing";
import { arcTestnet } from "@/lib/arc";
import type { X402AuthorizationSubmittedView, X402AuthorizationView } from "@/lib/agon/types";
import { StaffButton, StaffError } from "@/components/admin/ui";

type Props = {
  intentId: string;
  authorization: X402AuthorizationView;
  preview?: boolean;
  onSubmitted: (value: X402AuthorizationSubmittedView) => void;
};

export function X402AuthorizationSigner({ intentId, authorization, preview = false, onSubmitted }: Props) {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending: switching } = useSwitchChain();
  const { openConnectModal } = useConnectModal();
  const { signTypedDataAsync } = useSignTypedData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gate = getX402SigningGate(authorization, { preview, address, isConnected, chainId });

  async function sign() {
    if (!address || gate !== "ready") return;
    setBusy(true);
    setError(null);
    try {
      const signature = await signTypedDataAsync({
        account: address,
        domain: authorization.payload.domain,
        types: authorization.payload.types,
        primaryType: authorization.payload.primaryType,
        message: {
          ...authorization.payload.message,
          value: BigInt(authorization.payload.message.value),
          validAfter: BigInt(authorization.payload.message.validAfter),
          validBefore: BigInt(authorization.payload.message.validBefore),
        },
      } as never);
      const submitted = await submitX402AuthorizationSignature(intentId, {
        payloadHash: authorization.payloadHash,
        signature,
      });
      rememberX402Signature(intentId, signature);
      onSubmitted(submitted);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The wallet did not sign. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-3">
      <p className="text-[15px] leading-[22px]">Check the amount, who is paid and the time limit in your wallet. Signing does not send the payment yet.</p>
      {preview ? <p className="text-[15px] text-[color:var(--r2-attention)]">Sample only. Nothing can be signed here.</p> : null}
      {gate === "connect_wallet" ? <StaffButton variant="primary" onClick={() => openConnectModal?.()} disabled={!openConnectModal}>Connect a wallet to sign</StaffButton> : null}
      {gate === "switch_chain" ? <StaffButton variant="primary" onClick={() => switchChain({ chainId: arcTestnet.id })} disabled={switching}>{switching ? "Check your wallet" : "Switch network"}</StaffButton> : null}
      {gate === "wrong_account" ? <StaffError>This wallet is not the one that prepared the payment. Switch accounts first.</StaffError> : null}
      {gate === "ready" ? <StaffButton variant="primary" onClick={() => void sign()} disabled={busy}>{busy ? "Check your wallet" : "Sign the payment"}</StaffButton> : null}
      {error ? <StaffError>{error}</StaffError> : null}
    </div>
  );
}
