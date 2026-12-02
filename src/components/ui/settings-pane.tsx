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
 */

/** The 3px ring the shell uses (site-shell.css), for controls outside `.page-header`. */
export const RING =
  "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]";

/** Title and one line at the top of a pane. */
export function PaneHeader({ title, lead }: { title?: ReactNode; lead?: ReactNode }) {
  if (!title && !lead) return null;
  return (
    <header className="mb-6">
      {title && <h2 className="page-title text-xl text-[var(--bb-deep)]">{title}</h2>}
      {lead && <p className={cn("max-w-xl text-sm leading-6 text-[var(--site-quiet)]", title && "mt-1")}>{lead}</p>}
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
    <section className={cn("mt-8 first:mt-0", className)}>
      {(title || description) && (
        <div className="mb-1">
          {title && <h3 className="text-[0.8125rem] font-bold text-[var(--bb-deep)]">{title}</h3>}
          {description && <p className="mt-0.5 text-[0.8125rem] text-[var(--site-quiet)]">{description}</p>}
        </div>
      )}
      <div className="divide-y divide-[var(--site-hairline)] border-y border-[var(--site-hairline)]">{children}</div>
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
    <div
      className={cn(
        "flex min-h-14 gap-x-4 gap-y-3 py-3.5",
        stacked ? "flex-col" : "flex-wrap items-center justify-between",
      )}
    >
      <div className={cn("min-w-0", !stacked && "flex-[1_1_14rem]")}>
        <p
          id={labelId}
          className={cn(
            "flex items-center gap-2 text-sm font-semibold",
            disabled ? "text-[var(--site-quiet)]" : "text-[var(--bb-deep)]",
          )}
        >
          {label}
          {meta && (
            <span className="rounded-full border border-[var(--site-border)] px-1.5 text-[0.6875rem] font-semibold text-[var(--site-quiet)]">
              {meta}
            </span>
          )}
        </p>
        {description && (
          <p className="mt-0.5 text-[0.8125rem] leading-5 text-[var(--site-quiet)]">{description}</p>
        )}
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
      {icon && <span className="flex size-8 shrink-0 items-center justify-center text-[var(--site-nav-ink)]">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[var(--bb-deep)]">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[0.8125rem] leading-5 text-[var(--site-quiet)]">{description}</span>
        )}
      </span>
      {trailing}
      <ChevronRight aria-hidden className="size-4 shrink-0 text-[var(--site-quiet)]" />
    </>
  );
  const cls = cn(
    "-mx-2 flex min-h-14 w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-left",
    "transition-colors duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)] hover:bg-[var(--site-nav-wash)] active:bg-[var(--site-nav-wash-press)]",
    RING,
  );
  // The wrapper takes the group's hairline; the row inside reaches 8px past it each side
  // so its hover wash has room, without the hairline bending round its corners.
  return (
    <div className="py-1">
      {href ? (
        <a href={href} onClick={onClick} className={cls}>
          {body}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {body}
        </button>
      )}
    </div>
  );
}

/**
 * A small switch: a 32 by 18 pill, the thumb slides, the track fills with ink when on.
 * A plain `role="switch"` button, so a screen reader says "on" or "off". The drawing
 * stays small; an invisible ::after reaches 44 by 44 so a thumb can hit it.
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
      className={cn(
        "relative inline-flex h-[18px] w-8 shrink-0 cursor-pointer items-center rounded-full border-[1.5px] p-px",
        "after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2 after:content-['']",
        "transition-colors duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)]",
        "[html[data-motion=reduced]_&]:transition-none",
        on ? "border-[var(--bb-deep)] bg-[var(--bb-deep)]" : "border-[var(--bb-border,var(--site-border))] bg-[var(--bb-wash)]",
        RING,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "block size-3 rounded-full transition-[translate] duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)]",
          "[html[data-motion=reduced]_&]:transition-none",
          on ? "translate-x-[14px] bg-[var(--bb-sheet)]" : "translate-x-0 bg-[var(--bb-border,var(--site-border))]",
        )}
      />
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
