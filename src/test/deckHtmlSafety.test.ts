import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "@/lib/parseDeckText";

/** Every real tag left in the text. Anything written as &lt; is only text, so it cannot run. */
const tags = (html: string) => html.match(/<[^>]*>?/g) ?? [];

describe("deck text cannot run code in a student's browser", () => {
  const attacks = [
    "<img/onerror=alert(1) src=x>",
    '<img src="x"onerror=alert(1)>',
    "<svg/onload=alert(1)>",
    "<svg><animate onbegin=alert(1) attributeName=x>",
    '<a href="java&#115;cript:alert(1)">x</a>',
    '<a href="java\tscript:alert(1)">x</a>',
    '<a href="data:text/html,x">x</a>',
    "<scr<script>ipt>alert(1)</script>",
    "<form action=https://bad.example><button>Sign in</button></form>",
    '<base href="https://bad.example/">',
    '<img src="https://ok.example/a.png" alt="x" onerror="alert(1)">',
    "<img src=x onerror=alert(1)",
  ];
  it.each(attacks)("%s", (attack) => {
    for (const tag of tags(sanitizeHtml(attack))) {
      expect(tag).toMatch(/^<(\/?(a|b|br)|a href="https:\/\/[^"<>]*" target="_blank" rel="noopener noreferrer"|img src="https:\/\/[^"<>]*" alt="[^"<>]*")>$/);
    }
  });

  it("keeps the formatting decks use, and plain maths signs", () => {
    expect(sanitizeHtml("H<sub>2</sub>O is <b>bent</b><br/>&Delta;G")).toBe("H<sub>2</sub>O is <b>bent</b><br>&Delta;G");
    expect(sanitizeHtml("pKa < 5 and $x > 2$")).toBe("pKa &lt; 5 and $x &gt; 2$");
    expect(sanitizeHtml('<a href="https://ok.example/a?b=1&c=2">notes</a>')).toContain('href="https://ok.example/a?b=1&amp;c=2"');
  });

  it("gives the same answer when run twice, since decks are cleaned on upload and again on arrival", () => {
    for (const text of [...attacks, "a < b & c", '<img src="https://ok.example/a.png?x=1&y=2" alt="a &amp; b">']) {
      const once = sanitizeHtml(text);
      expect(sanitizeHtml(once)).toBe(once);
    }
  });
});
