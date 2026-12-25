"use client";

import { useEffect, useState } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount, useChainId, useDisconnect, useSwitchChain } from "wagmi";

import { shortCode } from "@/lib/admin";
import { arcTestnet } from "@/lib/arc";
import { StaffButton } from "./ui";

/// Connects, switches or disconnects the browser wallet that signs console actions.
export function WalletControl() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { address, isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { disconnect } = useDisconnect();
  const chainId = useChainId();
  const { switchChain, isPending } = useSwitchChain();

  if (!mounted || !isConnected || !address) return <StaffButton onClick={openConnectModal} disabled={!mounted || !openConnectModal}>Connect a wallet</StaffButton>;
  if (chainId !== arcTestnet.id) return <StaffButton variant="primary" disabled={isPending} onClick={() => switchChain({ chainId: arcTestnet.id })}>{isPending ? "Check your wallet" : "Switch network"}</StaffButton>;
  return <StaffButton onClick={() => disconnect()}>Disconnect {shortCode(address)}</StaffButton>;
}
