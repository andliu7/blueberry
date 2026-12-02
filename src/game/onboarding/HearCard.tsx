/**
 * "How did you hear about us?", one card on the path after the first cleared
 * lesson, shown once (design 12.3). It was an onboarding step until 19 Nov.
 *
 * A pick sends one analytics choice, and only if the student has agreed to
 * share usage stats. Closing the card sends nothing. No free text is asked.
 */
import { trackChoice } from "@/lib/analytics";
import { HEAR_CHOICES } from "./flow";
import { HEAR_ASK, HEAR_CLOSE, HEAR_LABEL, withoutMark } from "./copy";
import { CloseIcon } from "./icons";
import "./afterClear.css";

export default function HearCard({ onDone }: { readonly onDone: () => void }) {
  return (
    <section className="ac-hear" aria-labelledby="ac-hear-ask">
      <div className="ac-hear__head">
        <h2 className="ac-hear__ask" id="ac-hear-ask">
          {withoutMark(HEAR_ASK)}
        </h2>
        <button type="button" className="ac-hear__close" aria-label={withoutMark(HEAR_CLOSE)} onClick={onDone}>
          <CloseIcon width={20} height={20} />
        </button>
      </div>
      <ul className="ac-hear__chips">
        {HEAR_CHOICES.map((choice) => (
          <li key={choice}>
            <button
              type="button"
              className="ac-chip ac-chip--card"
              onClick={() => {
                trackChoice("onboarding.hear", choice);
                onDone();
              }}
            >
              {withoutMark(HEAR_LABEL[choice])}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
