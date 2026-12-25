/**
 * The wordmark: Bloom beside "Blue" stacked over "Berry", left aligned, two
 * tones. The word is the owner's pick C (2026-10-17: "I like the left align and
 * the lavender on blue"); Bloom beside it is pick F, the same day ("I want the
 * blueberry actually"). BrandLink draws the link around both: a card with an
 * outline and a lip, the frame andliu.dev's header wordmark sits in
 * (tabs.css .tabbar-brand).
 *
 * On hover or keyboard focus the letters roll to "Home" over "Page" (owner,
 * 24 Dec), the first line and then the second (components/ui/flip-word.tsx).
 * They only move inside BrandLink's `flip-host`, which it wears when the link
 * really goes to the website's home page.
 *
 * aria-hidden: the link around it carries the name.
 */

import { FlipWord } from "@/components/ui/flip-word";
import { BlueberryMark } from "../../mascot/BlueberryMark";

export function BrandMark() {
  return (
    <span className="brand-lockup" aria-hidden="true">
      {/* On a pale disc, as BloomAvatar does: the navy berry alone reads as a
          dark blob on the night card. */}
      <span className="brand-lockup__disc">
        <BlueberryMark eyes mood="happy" className="brand-lockup__bloom" />
      </span>
      <span className="brand-mark">
        <span className="brand-mark__line--top">
          <FlipWord from="Blue" to="Home" />
        </span>
        <span className="brand-mark__line--bottom">
          <FlipWord from="Berry" to="Page" start={4} />
        </span>
      </span>
    </span>
  );
}
