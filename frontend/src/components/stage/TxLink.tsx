import { shortHash } from "@/lib/agon/stage-view";

export function TxLink({ url }: { url: string | null }) {
  if (!url) return null;
  const hash = url.split("/").pop() ?? url;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-[8px] text-[13px] font-medium text-[color:var(--r2-action)] underline decoration-[color:var(--r2-edge)] underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)]">
      Technical details<span className="sr-only"> of payment {shortHash(hash)}, opens in a new tab</span>
    </a>
  );
}
