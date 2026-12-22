"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount, useAccountEffect } from "wagmi";
import { useAuth } from "@/hooks/useAuth";
import { LoginModal } from "@/components/pengu/LoginModal";

/// The navbar LOGIN entry. Two states share the button:
/// - Connected wallet (wagmi) OR active SIWE session: shows the short address
///   so the header reflects reality even before the SIWE round-trip completes.
///   The SIWE session address wins if both exist (e.g., right after the JWT
///   issues), so a wallet swap in MetaMask without a fresh SIWE doesn't make
///   the header lie about who's signed in to the backend.
/// - Neither: shows the chunky "sign in" CTA that opens the login popout.
export function LoginButton({ variant = "legacy" }: { variant?: "legacy" | "r2" } = {}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { me } = useAuth();
  const { address: wallet, isConnected } = useAccount();
  const display = me?.address ?? (isConnected ? wallet : null);
  const short = display ? `${display.slice(0, 6)}…${display.slice(-4)}` : null;

  // Surface the sign-in popout the moment a wallet connects so the user is
  // prompted for the SIWE signature, instead of being left connected-but-not-
  // signed-in with no cue. `isReconnected` is false only on a fresh, user-
  // initiated connect, so a boot-time wallet reconnect on page load does NOT
  // re-pop the modal. We skip it when a session already exists (e.g. a Circle
  // user, who has no wallet to connect anyway). The sign-in page already shows
  // the same step, so it does not pop there.
  useAccountEffect({
    onConnect({ isReconnected }) {
      if (!isReconnected && !me && pathname !== "/login") setOpen(true);
    },
  });

  return (
    <>
      {variant === "r2" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center whitespace-nowrap rounded-[12px] px-3 text-[15px] font-medium text-[color:var(--r2-action)] hover:bg-[color:var(--r2-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]"
        >
          {short ?? "Sign in"}
        </button>
      ) : short ? (
        <button
          onClick={() => setOpen(true)}
          className="min-h-11 whitespace-nowrap border border-ink bg-canvas px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink transition-colors hover:bg-canvas-3 max-[359px]:px-2"
        >
          {short}
        </button>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap bg-accent px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-accent-ink transition-colors hover:bg-accent-press max-[359px]:gap-1 max-[359px]:px-2"
          style={{ clipPath: "polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%)" }}
        >
          SIGN IN <span aria-hidden>→</span>
        </button>
      )}
      <LoginModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
