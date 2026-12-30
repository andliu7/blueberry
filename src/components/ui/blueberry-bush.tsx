/**
 * Bloom's other side on the home page: a cartoon blueberry bush in the vivid green (owner, 29 Dec 2026).
 * Flat shapes only, so it costs nothing until he flips. One berry wears Bloom's face, so it is still him.
 */
const BERRIES = [
  [58, 74, 15],
  [146, 82, 16],
  [82, 126, 15],
  [134, 132, 14],
  [104, 46, 13],
] as const;

const LEAVES = [
  [38, 100, -50],
  [62, 44, -28],
  [142, 44, 30],
  [168, 104, 56],
  [114, 82, 12],
  [54, 138, -70],
  [156, 142, 74],
] as const;

export function BlueberryBush({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden focusable="false">
      <ellipse cx="100" cy="188" rx="54" ry="6" fill="#142361" opacity="0.14" />
      <path d="M90 188c2-18 0-30-8-42M110 188c-2-20 2-32 12-44M100 188v-50" fill="none" stroke="#7a4a21" strokeWidth="9" strokeLinecap="round" />
      {/* The darker shape sits lower, so the bush has a thick edge like the site's buttons. */}
      <path d="M44 160c-24 0-36-20-27-39-15-15-6-41 15-43 0-25 25-39 45-28 10-24 46-24 56-1 21-9 43 7 41 29 20 4 27 29 12 43 8 20-6 39-28 39-10 13-28 13-37 3-11 11-29 11-39 0-10 10-28 10-38-3z" fill="#0e9c43" transform="translate(0 7)" />
      <path d="M44 160c-24 0-36-20-27-39-15-15-6-41 15-43 0-25 25-39 45-28 10-24 46-24 56-1 21-9 43 7 41 29 20 4 27 29 12 43 8 20-6 39-28 39-10 13-28 13-37 3-11 11-29 11-39 0-10 10-28 10-38-3z" fill="#1ed760" />
      {LEAVES.map(([x, y, turn]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <path d="M0-17c12 8 12 24 0 33c-12-9-12-25 0-33z" fill="#5ef08f" />
          <path d="M0-9v20" stroke="#0e9c43" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      ))}
      {BERRIES.map(([x, y, r]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <circle r={r} fill="#2742a5" />
          <circle r={r * 0.86} cx={-r * 0.08} cy={-r * 0.1} fill="#4d74e0" />
          <path d={`M0 ${-r * 0.95}l3 4 5-1-2 5 3 4-6 0-3 4-3-4-6 0 3-4-2-5 5 1z`} fill="#142361" />
          <ellipse cx={-r * 0.45} cy={r * 0.05} rx={r * 0.16} ry={r * 0.26} fill="#c9d9ff" transform="rotate(24)" />
        </g>
      ))}
      {/* Bloom, peeking out. */}
      <g transform="translate(108 104)">
        <circle r="24" fill="#2742a5" />
        <circle r="21.5" cx="-1" cy="-1.5" fill="#4d74e0" />
        <path d="M0-26l4 5 7-1-3 6 4 5-8 0-4 5-4-5-8 0 4-5-3-6 7 1z" fill="#142361" />
        <circle cx="-8" cy="3" r="6" fill="#fff" />
        <circle cx="8" cy="3" r="6" fill="#fff" />
        <circle cx="-7" cy="3.6" r="3.2" fill="#0f172a" />
        <circle cx="9" cy="3.6" r="3.2" fill="#0f172a" />
        <circle cx="-5.8" cy="2.2" r="1.2" fill="#fff" />
        <circle cx="10.2" cy="2.2" r="1.2" fill="#fff" />
        <path d="M-5 11.5q5 5 10 0" fill="none" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}
