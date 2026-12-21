/// R2 motion (agon-ui skill). Durations in seconds for framer-motion.
/// Motion never starts a request and never stands in for a confirmed outcome.
export const R2_EASE = [0.22, 1, 0.36, 1] as const;

export const R2_MOTION = {
  press: { duration: 0.1, ease: R2_EASE },
  select: { duration: 0.16, ease: R2_EASE },
  enter: { duration: 0.24, ease: R2_EASE },
  confirm: { duration: 0.18, ease: R2_EASE },
} as const;

/// Entering a review step on a phone: 12 px rise and fade. Reduced motion: no travel.
export function reviewEnter(reduced: boolean) {
  return reduced
    ? { initial: { opacity: 1, y: 0 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } }
    : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: R2_MOTION.enter };
}
