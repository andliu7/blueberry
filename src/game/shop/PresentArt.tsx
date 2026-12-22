/**
 * The present as a flat picture, for the places that only show it: the
 * "Open now / Save for later" sheet, the saved presents in Me, the present at
 * the end of each section on the path, and the development galleries.
 *
 * It is the same present that opens (Present.tsx): Blueberry's blue paper and
 * the gold ribbon of REWARD_WRAP in giftRevealModel.ts. It is drawn flat here
 * because these places can show several at once, on the first paint, where
 * the real box (a few dozen 3-D faces and a stylesheet carried as text)
 * would cost too much.
 *
 * viewBox 120 by 104, the size the chest drawing it replaces had, so every
 * frame that held the chest holds this.
 *
 * Colours are classes in presentArt.css, not hex here, so the grey "not yours
 * yet" coat and the night page can change them.
 */
import "./presentArt.css";

export function PresentArt({
  open = false,
  empty = false,
  locked = false,
  lidClassName = "",
  className = "",
}: {
  /** The lid stands up and back, and the inside shows. */
  readonly open?: boolean;
  /** Open with nothing left inside: no light and no coins. */
  readonly empty?: boolean;
  /** Grey: earned by something not done yet. */
  readonly locked?: boolean;
  /** An extra class on the lid, for a caller that moves the lid itself. */
  readonly lidClassName?: string;
  readonly className?: string;
}) {
  const classes = ["present-art", open ? "is-open" : "", locked ? "is-locked" : "", className].filter(Boolean).join(" ");
  return (
    <svg viewBox="0 0 120 104" className={classes} aria-hidden>
      <ellipse cx="60" cy="98" rx="44" ry="5" className="pa-shadow" />
      {/* The inside, drawn only once open: a closed box has no inside to see. */}
      {open ? (
        <g>
          <rect x="18" y="42" width="84" height="12" rx="3" className="pa-inside" />
          {empty ? null : (
            <>
              <ellipse cx="60" cy="40" rx="54" ry="20" className="pa-glow" />
              <circle cx="40" cy="46" r="6" className="pa-coin" />
              <circle cx="80" cy="46" r="6" className="pa-coin" />
              <circle cx="52" cy="43" r="7" className="pa-coin-lo" />
              <circle cx="68" cy="43" r="7" className="pa-coin" />
              <circle cx="60" cy="38" r="6" className="pa-coin" />
              <path d="M60 18l2.4 5.6 5.6 2.4-5.6 2.4L60 34l-2.4-5.6-5.6-2.4 5.6-2.4z" className="pa-twinkle" />
            </>
          )}
        </g>
      ) : null}
      {/* The box: its bottom edge, the face, then the ribbon down the front. */}
      <rect x="16" y="54" width="88" height="40" rx="7" className="pa-paper-lo" />
      <rect x="16" y="48" width="88" height="40" rx="7" className="pa-paper" />
      <rect x="53" y="48" width="14" height="40" className="pa-ribbon" />
      <rect x="53" y="86" width="14" height="8" className="pa-ribbon-lo" />
      {/* The lid with its ribbon and bow. Open, it stands up and back (presentArt.css). */}
      <g className={`present-art__lid ${lidClassName}`}>
        <rect x="10" y="44" width="100" height="8" rx="3" className="pa-paper-lo" />
        <rect x="10" y="32" width="100" height="17" rx="5" className="pa-paper-hi" />
        <rect x="53" y="32" width="14" height="20" className="pa-ribbon" />
        <path d="M17 37h28M75 37h28" className="pa-hi" strokeWidth="3" strokeLinecap="round" />
        <path d="M60 33C52 18 34 14 32 24C31 31 46 34 60 33Z" className="pa-ribbon" />
        <path d="M60 33C68 18 86 14 88 24C89 31 74 34 60 33Z" className="pa-ribbon" />
        <path d="M56 31C50 24 40 21 38 25C37 28 46 30 56 31Z" className="pa-ribbon-lo" />
        <path d="M64 31C70 24 80 21 82 25C83 28 74 30 64 31Z" className="pa-ribbon-lo" />
        <rect x="54" y="26" width="12" height="10" rx="4" className="pa-knot" strokeWidth="1.5" />
      </g>
    </svg>
  );
}
