"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppHeader } from "@/components/pengu/AppHeader";
import { Arrow, R2Button, R2Line, R2Notice, R2Page } from "@/components/r2/ui";
import { LoginButton } from "@/components/pengu/LoginButton";
import { approveCliDevice, fetchCliDeviceInfo, type CliDeviceInfo } from "@/lib/auth";
import { useAuth } from "@/hooks/useAuth";

/// The terminal sign-in approval. It has no frame of its own, so it follows key permission.
export function CliAuthorizeClient() {
  const params = useSearchParams();
  const userCode = (params.get("user_code") ?? "").trim().toUpperCase();
  const { me, settling } = useAuth();
  const [device, setDevice] = useState<CliDeviceInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    if (!userCode) {
      setError("This approval link has no device code.");
      return;
    }
    let cancelled = false;
    void fetchCliDeviceInfo(userCode)
      .then((next) => {
        if (!cancelled) {
          setDevice(next);
          setApproved(next.status === "approved");
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "device request not found");
      });
    return () => {
      cancelled = true;
    };
  }, [userCode]);

  async function approve() {
    setWorking(true);
    setError(null);
    try {
      await approveCliDevice(userCode);
      setApproved(true);
      setDevice((current) => current ? { ...current, status: "approved" } : current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "could not approve CLI access");
    } finally {
      setWorking(false);
    }
  }

  const status = approved ? "approved" : device?.status;
  const muted = "text-[15px] leading-[22px] text-[color:var(--r2-muted)]";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main>
        <R2Page title="Review terminal access" subtitle={device ? <span className="break-words">{device.clientName} · Short session</span> : undefined} back={{ href: "/account#access", label: "Back to Connected apps" }}>
          {!device ? (
            error ? <R2Notice tone="attention" role="alert" title="This request cannot be used">Start a new login from your terminal.</R2Notice>
              : <p role="status" className={muted}>Checking the request</p>
          ) : (
            <>
              {status === "approved" ? <R2Notice tone="ok" role="status" title="Approved">Go back to your terminal. It can continue now.</R2Notice>
                : status === "expired" ? <R2Notice tone="attention" role="status" title="This request expired">Start a new login from your terminal.</R2Notice>
                  : status === "consumed" ? <R2Notice tone="attention" role="status" title="Already used">Start a new login from your terminal.</R2Notice>
                    : <R2Notice tone="attention" title="What the terminal can do">Act as you on Agon until its session ends. It gets no wallet key.</R2Notice>}
              <dl className="mt-6">
                <R2Line label="Device code" value={<span className="tracking-[0.12em]">{userCode}</span>} />
                <R2Line label="Access" value={<span className="block max-w-[30ch] break-words">{device.scopes.join(", ")}</span>} />
                {me ? <R2Line label="Acting for" value={`${me.address.slice(0, 6)}…${me.address.slice(-4)}`} /> : null}
              </dl>
              {status === "pending" ? <p className="mt-2 text-[13px] leading-[18px] text-[color:var(--r2-muted)]">Approve only if your terminal shows this same code.</p> : null}
              {error ? <p role="alert" className="mt-4 text-[15px] leading-[22px] text-[color:var(--r2-error)]">That did not go through. Try again, or start a new login.</p> : null}
              {status === "pending" ? (
                <div className="mt-6 grid gap-2">
                  {me ? <R2Button busy={working} disabled={settling} onClick={() => void approve()}>{working ? "Approving" : <>Approve this terminal <Arrow /></>}</R2Button>
                    : <div className="flex flex-wrap items-center gap-3"><LoginButton variant="r2" /><span className={muted}>Sign in to approve.</span></div>}
                  <R2Button variant="text" href="/account#access" disabled={working}>Not now</R2Button>
                </div>
              ) : null}
            </>
          )}
        </R2Page>
      </main>
    </div>
  );
}
