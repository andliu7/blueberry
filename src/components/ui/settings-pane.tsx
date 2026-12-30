import { useId, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The parts Me's panes are built from (owner, 19 Nov: "use this as inspiration for a
 * settings remodel", a chatcn settings panel). Adapted, not pasted: no new package, the
 * site's own tokens, and native inputs underneath every control.
 *
 * The idea taken from it: the panel is already a surface, so a group is a small title and
 * rows split by hairlines, never a card inside the card. A row is words on the left and
 * its control on the right, and the control drops under the words when the row runs out
 * of room (a phone).
 *
 * Owner, 29 Dec 2026: "keep the profile page and everything consistent with the app."
 * So the titles, rows and switches are the game's own (game/tabs/me/me.css).
 */

/** The 3px ring the shell uses (site-shell.css), for controls outside `.page-header`. */
export const RING =
  "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]";

/** Title and one line at the top of a pane. */
export function PaneHeader({ title, lead }: { title?: ReactNode; lead?: ReactNode }) {
  if (!title && !lead) return null;
  return (
    <header className={lead ? undefined : "mb-5"}>
      {title && <h2 className="me-pane-title">{title}</h2>}
      {lead && <p className="me-site__lead">{lead}</p>}
    </header>
  );
}

/** A small title, an optional line, then hairline rows. No box. */
export function SettingsGroup({
  title,
  description,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("me-site__group", className)}>
      {title && <h3 className="me-h2">{title}</h3>}
      {description && <p className="me-site__lead">{description}</p>}
      <div className="me-rows">{children}</div>
    </section>
  );
}

/**
 * One setting: label and description on the left, control on the right.
 * `stacked` puts a wide control full width under the words. `disabled` steps the words
 * down to the quiet ink rather than fading them, so they still pass 4.5:1.
 */
export function SettingsRow({
  label,
  description,
  control,
  stacked,
  disabled,
  meta,
  labelId,
}: {
  label: ReactNode;
  description?: ReactNode;
  control?: ReactNode;
  stacked?: boolean;
  disabled?: boolean;
  meta?: ReactNode;
  labelId?: string;
}) {
  return (
    <div className={cn("me-row me-row-static", stacked && "flex-col !items-stretch")}>
      <div className="me-row-text">
        <p id={labelId} className={cn("me-row-title", disabled && "me-muted")}>
          {label} {meta && <span className="me-site__badge">{meta}</span>}
        </p>
        {description && <p className="me-row-detail">{description}</p>}
      </div>
      {control && <div className={cn("shrink-0", stacked && "w-full")}>{control}</div>}
    </div>
  );
}

/** A row that goes somewhere: icon, words, chevron. A button or a link. */
export function LinkRow({
  icon,
  label,
  description,
  href,
  onClick,
  trailing,
}: {
  icon?: ReactNode;
  label: ReactNode;
  description?: ReactNode;
  href?: string;
  onClick?: () => void;
  trailing?: ReactNode;
}) {
  const body = (
    <>
      {icon && (
        <span className="me-row-icon" aria-hidden>
          {icon}
        </span>
      )}
      <span className="me-row-text">
        <span className="me-row-title">{label}</span>
        {description && <span className="me-row-detail">{description}</span>}
      </span>
      {trailing}
      <ChevronRight aria-hidden className="me-row-chevron size-5" strokeWidth={3} />
    </>
  );
  return href ? (
    <a href={href} onClick={onClick} className="me-row">
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className="me-row">
      {body}
    </button>
  );
}

/**
 * The game's switch: a grey track, green when on. A plain `role="switch"` button, so a
 * screen reader says "on" or "off".
 */
export function SmallSwitch({
  on,
  onToggle,
  label,
  labelledBy,
}: {
  on: boolean;
  onToggle: () => void;
  label?: string;
  labelledBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onClick={onToggle}
      className="me-site__switch"
    >
      <span className="me-switch block" aria-hidden>
        <span className="me-switch-knob" />
      </span>
    </button>
  );
}

/**
 * Two to four choices in one track. Native radios underneath, so Tab enters the group
 * and the arrow keys move; the chosen one is a white chip with an outline. Moves at once.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string; swatch?: string }[];
  onChange: (next: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex w-full rounded-xl bg-[var(--bb-wash)] p-1 sm:w-auto", className)}
    >
      {options.map((option) => {
        const chosen = option.id === value;
        return (
          <label
            key={option.id}
            className={cn(
              "relative flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm sm:flex-none",
              "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-[var(--ring)]",
              chosen
                ? "bg-[var(--bb-sheet)] font-bold text-[var(--bb-deep)] shadow-[inset_0_0_0_1.5px_var(--bb-border,var(--site-border))]"
                : "font-semibold text-[var(--site-quiet)] hover:text-[var(--bb-deep)]",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={chosen}
              onChange={() => onChange(option.id)}
              className="sr-only"
            />
            {option.swatch && (
              <span
                aria-hidden
                className="size-3 shrink-0 rounded-full border border-[var(--site-border)]"
                style={{ background: option.swatch }}
              />
            )}
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
