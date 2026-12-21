"use client";
import { useEffect, useRef, useState } from "react";

import { Arrow, R2Button, R2Notice } from "@/components/r2/ui";
import { refusalText, starsLabel } from "@/lib/agon/job-rating-view";
import { COMMENT_MAX, getJobRating, rateJob, type RatingStatus } from "@/lib/agon/ratings-api";

/// R2 keys "rate" (frame 41:2816) and "rated" (41:3654). Under a delivered job: the person who
/// paid rates it once, 1 to 5. Hidden for anyone else and for jobs that cannot be rated.
/// `initialStars` comes from a rating link; it only picks the score, the person still sends it.
/// The page scrolls here on #rate.
export function RatePanel({ jobId, agent, initialStars = 0 }: { jobId: string; agent: string | null; initialStars?: number }) {
  const [status, setStatus] = useState<RatingStatus | null>(null);
  const [stars, setStars] = useState(initialStars);
  const ref = useRef<HTMLElement | null>(null);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getJobRating(jobId).then((s) => { if (live) setStatus(s); }).catch(() => { if (live) setStatus(null); });
    return () => { live = false; };
  }, [jobId]);

  useEffect(() => {
    if (status && typeof window !== "undefined" && window.location.hash === "#rate") ref.current?.scrollIntoView({ block: "start" });
  }, [status]);

  async function send() {
    if (stars < 1) return;
    setSending(true);
    setError(null);
    try {
      const out = await rateJob(jobId, stars, comment);
      setStatus({ canRate: false, reason: "already_rated", rating: out.rating });
    } catch {
      setError("The rating did not save. Try again.");
    } finally {
      setSending(false);
    }
  }

  if (!status) return null;
  if (!status.canRate) {
    if (status.rating) {
      return (
        <section ref={ref} id="rate" aria-labelledby="rate-heading" className="mt-8 scroll-mt-24">
          <h2 id="rate-heading" className="sr-only">Your rating</h2>
          <R2Notice tone="ok" title={`${status.rating.stars} out of 5`}>You&apos;ve rated this answer. This rating can&apos;t be submitted again.</R2Notice>
          {status.rating.comment ? <p className="mt-3 break-words text-[15px] leading-[22px] text-ink">{status.rating.comment}</p> : null}
        </section>
      );
    }
    const text = refusalText(status.reason);
    return text ? <p id="rate" className="mt-8 scroll-mt-24 text-[15px] text-[color:var(--r2-muted)]">{text}</p> : null;
  }

  return (
    <section ref={ref} id="rate" aria-labelledby="rate-heading" className="mt-8 scroll-mt-24">
      <h2 id="rate-heading" className="text-[24px] font-bold leading-[30px] text-ink">Rate this answer</h2>
      <p className="mt-2 text-[15px] text-[color:var(--r2-muted)]">How useful was {agent ?? "the agent"}&apos;s answer?</p>
      <div role="radiogroup" aria-label="Rating from 1 to 5" className="mt-6 grid grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={starsLabel(n)} onClick={() => setStars(n)}
            className={`r2-press grid h-[58px] place-items-center rounded-[16px] text-[20px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action-focus)] ${stars === n ? "bg-[color:var(--r2-action)] text-[color:var(--r2-on-action)]" : "bg-[color:var(--r2-soft)] text-ink"}`}>
            {n}
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-[13px] text-[color:var(--r2-muted)]"><span>Poor</span><span>Excellent</span></div>
      <div className="mt-6 rounded-[20px] bg-[color:var(--r2-soft)] p-5">
        <p aria-live="polite" className="text-[16px] font-semibold text-ink">{error ?? (stars > 0 ? `${stars} out of 5` : "Pick 1 to 5")}</p>
        <p className="mt-2 text-[15px] leading-[22px] text-ink">You can rate this answer once. Your rating helps other people choose.</p>
      </div>
      <details className="mt-3 rounded-[16px] bg-[color:var(--r2-soft)] px-4 py-3">
        <summary className="min-h-11 cursor-pointer py-2.5 text-[15px] font-medium text-ink">Add a comment</summary>
        <label className="mt-2 block">
          <span className="sr-only">Comment</span>
          <textarea value={comment} onChange={(e) => setComment(e.target.value.slice(0, COMMENT_MAX))} rows={3} maxLength={COMMENT_MAX}
            className="w-full resize-y rounded-[12px] bg-[color:var(--r2-surface)] p-3 text-[15px] text-ink focus:outline-none focus:ring-2 focus:ring-[color:var(--r2-action)]" />
          <span className="mt-1 block text-right text-[13px] text-[color:var(--r2-muted)]">{comment.length}/{COMMENT_MAX}</span>
        </label>
      </details>
      <div className="mt-6"><R2Button onClick={() => void send()} disabled={stars < 1} busy={sending}>{sending ? "Sending" : "Send rating"} {sending ? null : <Arrow />}</R2Button></div>
    </section>
  );
}
