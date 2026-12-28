import { LANDING, sampleLines } from "@/lib/agon/landing";

import css from "./landing.module.css";
import { LandingLogo } from "./parts";
import { Reveal } from "./Reveal";

/// The finished example: two suppliers' offers and the answer an agent gives. It is real text on a
/// paper sheet, marked as an example, and nothing on it can be pressed or paid.
export function SampleReceipt() {
  return (
    <Reveal kind="receipt" className={css.receipt}>
      <figure data-piece aria-labelledby="receipt-label" className={css.receiptPiece}>
        <div aria-hidden className={css.backSheet} />
        <div className={css.sheet}>
          <span aria-hidden className={css.receiptLogo}><LandingLogo /></span>
          <figcaption id="receipt-label" className={css.receiptLabel}>{LANDING.sample.label}</figcaption>
          <p className={css.question}>{LANDING.sample.question}</p>
          <dl className={css.offers}>
            {sampleLines().map((o) => (
              <div key={o.name}>
                <dt>{o.name}</dt>
                <dd className={css.total}>{o.total}</dd>
                <dd className={css.terms}>{o.terms}</dd>
              </div>
            ))}
          </dl>
          <p data-strip className={css.strip}>{LANDING.sample.answer}</p>
        </div>
        <span aria-hidden className={`${css.seal} ${css.sealLarge}`} />
        <span aria-hidden className={`${css.seal} ${css.sealSmall}`} />
      </figure>
    </Reveal>
  );
}
