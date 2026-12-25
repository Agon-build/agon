import { R2Copy } from "@/components/r2/ui";
import { agoText, shortCode } from "@/lib/admin";
import { EXPLORER } from "@/lib/arc";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";
import { StaffCard, StaffEmpty, StaffStats } from "./ui";

/// usdc is null when the live read failed and nothing was remembered, which is not the same as zero.
/// staleSeconds is the age of a remembered balance shown in its place, null when the read is fresh.
type Wallet = { address: string; usdc: string | null; staleSeconds: number | null };
export interface Overview {
  chainId: number;
  coordinator: Wallet | null;
  treasury: Wallet | null;
  contracts: Array<Wallet & { key: string }>;
  counts: { contests: number; challenges: number; operators: number; agents: number; openContests: number; liveChallenges: number };
}

export function AdminOverview({ data }: { data: Overview }) {
  const { counts } = data;
  // Contests, challenges and trained agents are ArcRun's records, so an Agon console leaves them out.
  const stats = [
    { label: "Accounts", value: counts.operators },
    ...(IS_AGON_DEPLOYMENT ? [] : [
      { label: "Agents", value: counts.agents },
      { label: "Contests", value: `${counts.contests}, ${counts.openContests} open` },
      { label: "Challenges", value: `${counts.challenges}, ${counts.liveChallenges} live` },
    ]),
    { label: "Network number", value: String(data.chainId) },
  ];
  return (
    <>
      <StaffStats items={stats} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
        <WalletCard title="Fee wallet" note="Fees are paid in here." wallet={data.treasury} none="The fee wallet could not be read. Refresh to try again." />
        <WalletCard title="Service wallet" note="Pays network fees, which are also in USDC." wallet={data.coordinator} none="No service wallet is set." />
      </div>
    </>
  );
}

function WalletCard({ title, note, wallet, none }: { title: string; note: string; wallet: Wallet | null; none: string }) {
  return (
    <StaffCard title={title} note={note}>
      {!wallet ? <StaffEmpty>{none}</StaffEmpty> : (
        <div>
          {wallet.usdc == null
            ? <p className="text-[15px] font-medium text-[color:var(--r2-attention)]">Balance not read. Refresh to try again.</p>
            : <p className="text-[24px] font-semibold leading-[32px] tabular-nums [overflow-wrap:anywhere]">{wallet.usdc} USDC</p>}
          {wallet.usdc != null && wallet.staleSeconds != null ? <p className="text-[13px] leading-[18px] text-[color:var(--r2-attention)]">Read {agoText(wallet.staleSeconds)}. The network is busy.</p> : null}
          <p className="mt-1 flex flex-wrap items-center gap-x-1 text-[15px]">
            <a href={`${EXPLORER}/address/${wallet.address}`} target="_blank" rel="noreferrer" title={wallet.address} className="inline-flex min-h-11 items-center rounded-[12px] font-medium text-[color:var(--r2-action)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]">{shortCode(wallet.address)}<span className="sr-only">, opens the public record</span></a>
            <R2Copy text={wallet.address} what={`${title.toLowerCase()} address`} />
          </p>
        </div>
      )}
    </StaffCard>
  );
}
