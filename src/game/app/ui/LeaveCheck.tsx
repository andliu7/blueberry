/** "Leave this?" from the logo. The site's own dialog, so Escape, focus and the backdrop behave as everywhere else. */
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BrandTarget, LeaveReason } from "../brandLeave";
import "./press.css";

const COPY: Readonly<Record<LeaveReason, { readonly title: string; readonly body: string; readonly stay: string }>> = {
  cards: { title: "Leave these cards?", body: "If you're part way through a round, it ends here.", stay: "Keep studying" },
  focus: { title: "Leave your focus session?", body: "You're still in a focus session. The timer keeps running if you go.", stay: "Stay here" },
};

export default function LeaveCheck({
  reason,
  target,
  onStay,
  onLeave,
}: {
  readonly reason: LeaveReason;
  readonly target: BrandTarget;
  readonly onStay: () => void;
  readonly onLeave: () => void;
}) {
  const copy = COPY[reason];
  return (
    <Dialog open onOpenChange={(open) => !open && onStay()}>
      <DialogContent className="w-[min(28rem,calc(100vw-1.5rem))]! rounded-3xl!">
        <DialogHeader>
          <DialogTitle className="text-xl! font-extrabold!">{copy.title}</DialogTitle>
          <DialogDescription>{copy.body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <button type="button" className="btn3d btn3d--secondary" onClick={onLeave}>
            {target === "path" ? "Go to the Path" : "Go to home page"}
          </button>
          <button type="button" className="btn3d btn3d--primary" onClick={onStay}>
            {copy.stay}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
