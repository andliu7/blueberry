/** A flashlight, the Hint key's glyph. Decorative: the key says "Hint" in words. */
export function HintMark({ lit = false }: { readonly lit?: boolean }) {
  return (
    <svg className="mcq-hint__mark" viewBox="0 0 20 20" width="20" height="20" aria-hidden>
      <g transform="rotate(-45 10 10)">
        {lit ? <path d="M13.6 5.2 21 1.5v17l-7.4-3.7Z" fill="var(--bb-gold, #f5b521)" opacity="0.85" /> : null}
        <path d="M9.4 6.6 12.9 4a.7.7 0 0 1 1.1.6v10.8a.7.7 0 0 1-1.1.6l-3.5-2.6Z" fill="currentColor" />
        <rect x="-1" y="6.9" width="9.8" height="6.2" rx="1.6" fill="currentColor" />
        <rect x="3" y="9" width="3.4" height="2" rx="1" fill="var(--bb-card)" />
      </g>
    </svg>
  );
}
