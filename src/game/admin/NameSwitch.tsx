/**
 * The owner's "Show display names" switch (privacy, owner 17 Dec 2026).
 *
 * Draws nothing for anyone whose server role is not "owner" (adminNames.ts says
 * why the role, and not a browser flag, decides). For the owner it is one switch:
 * off shows "Andrew L.", on shows each learner's display name.
 *
 * Where you see it: the Activity page above the table, and the admin side panel.
 */
import { useAuth } from "@/lib/AuthContext";
import { useNameMode } from "./adminNames";

export function NameSwitch({ className = "" }: { className?: string }) {
  const { role } = useAuth();
  const { mode, canChoose, setMode } = useNameMode(role);
  if (!canChoose) return null;
  const on = mode === "display";
  return (
    <label className={`adm-switch ${className}`}>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        onChange={(e) => setMode(e.target.checked ? "display" : "short")}
      />
      <span className="adm-switch__track" aria-hidden />
      <span className="adm-switch__text">
        Show display names
        <small>{on ? "Learners show by the name they chose." : "Learners show as first name and last initial."}</small>
      </span>
    </label>
  );
}
