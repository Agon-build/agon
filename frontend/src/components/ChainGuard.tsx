"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAccount, useSwitchChain } from "wagmi";
import { arcTestnet } from "@/lib/arc";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";
import { isAgonRoute, isLegacyArcRunRoute } from "@/lib/agon/routes";
import { getAgonNetwork } from "@/lib/agon/network";

/// Routes where the user legitimately needs the wallet on a non-Arc chain.
/// The Funds top-up signs the burn step on whatever source chain the user picks,
/// so force-switching them back to Arc breaks the flow. Funds live on the
/// dedicated /wallet page, so it's exempt; ChainGuard resumes pinning Arc on
/// every other route. (Email / custodial users have no injected wallet, so the
/// guard never touches them.)
const NON_ARC_ROUTES = ["/bridge", "/wallet"];

/// Strict Arc-testnet enforcement. Mounted in the root layout so the moment a
/// connected wallet is on any chain other than Arc testnet, we prompt a switch
/// (once, automatically) and pin a non-dismissible banner with a manual switch
/// button. Wallets that have not added Arc fall through wagmi's add-chain path
/// because arcTestnet is fully described in lib/arc.ts. The banner uses a
/// z-index above the win modal so a wrong-chain warning is never hidden.
export function ChainGuard() {
  const pathname = usePathname() ?? "/";
  // account.chainId is the wallet's ACTUAL chain. useChainId() reports wagmi's
  // configured active chain, which can read as Arc even when the wallet sits on
  // an unconfigured chain (e.g. ETH mainnet), so the banner would never show.
  const { isConnected, chainId } = useAccount();
  const { switchChain, isPending, error } = useSwitchChain();
  const { network } = useAgonNetwork();
  const autoTried = useRef(false);

  const agonRoute = !isLegacyArcRunRoute(pathname) && (IS_AGON_DEPLOYMENT || isAgonRoute(pathname));
  const onBridgeRoute = NON_ARC_ROUTES.some((r) => pathname.startsWith(r));
  const targetNetwork = agonRoute ? network : getAgonNetwork("arc-testnet");
  const targetChainId = targetNetwork.chainId;
  const wrong = isConnected && chainId !== targetChainId && !(agonRoute ? false : onBridgeRoute);

  useEffect(() => {
    // Discovery should not unexpectedly move a connected wallet between
    // networks. Agon shows the mismatch and lets the user choose when to
    // switch; legacy ArcRun retains its established automatic guard.
    if (agonRoute) return;
    if (wrong && !autoTried.current) {
      autoTried.current = true;
      try {
        switchChain({ chainId: arcTestnet.id });
      } catch {
        // user-rejection bubbles into useSwitchChain.error; the banner stays
        // visible so they can retry from the button.
      }
    }
    if (!wrong) autoTried.current = false;
  }, [agonRoute, wrong, switchChain]);

  if (!wrong) return null;

  // The sign-in page asks for the switch itself.
  if (IS_AGON_DEPLOYMENT) return pathname === "/login" ? null : (
    <div role="status" className="border-b border-[color:var(--r2-edge)] bg-[color:var(--r2-attention-surface)] px-[22px] py-2 md:px-10">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4">
        <p className="text-[15px] leading-[22px] text-ink">{error ? "Your wallet did not switch. Try again." : "Your wallet is on another network."}</p>
        <button
          type="button"
          onClick={() => switchChain({ chainId: targetChainId })}
          disabled={isPending}
          className="-mx-2 inline-flex min-h-11 items-center rounded-[12px] px-2 text-[15px] font-semibold text-[color:var(--r2-attention)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-attention)] disabled:cursor-not-allowed"
        >
          {isPending ? "Check your wallet" : "Switch network"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-x-0 top-0 z-[60] flex flex-wrap items-center justify-center gap-3 bg-[#e0466e] px-4 py-2 text-white shadow-[0_2px_12px_rgba(0,0,0,0.15)]">
      <span className="font-mono text-xs">
        wrong network · {agonRoute ? "Agon is showing" : "ArcRun requires"} {targetNetwork.name} (chain {targetNetwork.chainId})
      </span>
      <button
        onClick={() => switchChain({ chainId: targetChainId })}
        disabled={isPending}
        className="rounded-full bg-pengu-card px-3 py-1 font-display text-xs uppercase tracking-wide text-[#e0466e] hover:bg-white/90 disabled:opacity-60"
      >
        {isPending ? "switching…" : `switch wallet to ${targetNetwork.brand.toLowerCase()} ${targetNetwork.environment.toLowerCase()}`}
      </button>
      {error ? <span className="font-mono text-[11px] opacity-90">{error.message}</span> : null}
    </div>
  );
}
