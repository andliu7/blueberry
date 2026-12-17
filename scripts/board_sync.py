"""
Keeps the admin task board (src/game/admin/TaskBoard.tsx) in step with one tracker file,
documentation/board-tracker.json, so updating the live board is a routine command.

What it does
  1. Reads the tracker: one entry per card (id, title, note, label, owner, pri, status) plus
     "synced", the status the live board last received for that card, and "synced_title",
     the title it last received. "note" is the one line under the title saying what the
     work is for.
  2. Rewrites the card block in TaskBoard.tsx between the BOARD-SYNC markers, so every
     tracked card is a seed with its current status (fresh browsers get it right away).
  3. For every card whose status differs from "synced", adds a status move to the moves
     block (browsers that already have the card get the new column once; the owner's
     own drags win after that). Move keys continue from the highest existing "mN".
  4. For every card whose title differs from "synced_title", adds a rename to the renames
     block (a browser or the shared board that still shows the old title gets the new one
     once; a title someone typed by hand is left alone). Keys continue from the highest "rN".
  5. Marks those cards as synced in the tracker.

Usage (from grignard-app-source):
  python scripts/board_sync.py              rewrite the working copy only
  python scripts/board_sync.py --stage      also build the same change on top of the
                                            committed TaskBoard.tsx and stage only that,
                                            so a commit ships the board without any other
                                            uncommitted work in the file. Needs a committed
                                            TaskBoard.tsx that already has the note field
                                            and the SEED_RENAMES block (16 Dec)
  python scripts/board_sync.py --dry-run    print what would change, write nothing

Optional Jev check: python scripts/board_sync.py --jev  asks Jev (Andrew's TypeSafe
decision model, see ~/.claude/skills/jev) to re-sort every card marked "recheck": true
from its "note", and prints Jev's column next to the tracker's. It changes nothing;
apply the answers you agree with by editing the tracker.

After --stage: git commit -m "Admin board: ..." then push the branch and branch:main.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOARD = ROOT / "src" / "game" / "admin" / "TaskBoard.tsx"
TRACKER = ROOT / "documentation" / "board-tracker.json"
REL = "src/game/admin/TaskBoard.tsx"

CARDS_START = "  // BOARD-SYNC:CARDS-START (written by scripts/board_sync.py from documentation/board-tracker.json; edit the tracker, not these lines)"
CARDS_END = "  // BOARD-SYNC:CARDS-END"
MOVES_START = "  // BOARD-SYNC:MOVES-START (written by scripts/board_sync.py)"
MOVES_END = "  // BOARD-SYNC:MOVES-END"
RENAMES_START = "  // BOARD-SYNC:RENAMES-START (written by scripts/board_sync.py)"
RENAMES_END = "  // BOARD-SYNC:RENAMES-END"
COLUMNS = {"todo", "doing", "done"}


def js(s: str) -> str:
    """A JavaScript string literal for a card title."""
    return json.dumps(s, ensure_ascii=False)


def card_line(c: dict) -> str:
    """One seed(...) line, the same shape the hand-written seeds use."""
    tail = [str(c["pri"]) if c.get("pri") else "undefined", js(c["note"])] if c.get("note") else ([str(c["pri"])] if c.get("pri") else [])
    rest = "".join(", " + x for x in tail)
    return f"  seed({c['num']}, {js(c['id'])}, {js(c['title'])}, {js(c['label'])}, {js(c['status'])}, {js(c.get('owner', 'Claude'))}{rest}),"


def existing_lines(text: str, start: str = MOVES_START, end: str = MOVES_END) -> list[str]:
    """Entry lines already inside a managed block, kept as they are."""
    if start not in text:
        return []
    block = text[text.index(start) + len(start): text.index(end)]
    return [ln for ln in block.split("\n") if ln.strip().startswith("{ key:")]


def next_key_number(text: str, letter: str) -> int:
    """The next free number for move keys ("m") or rename keys ("r")."""
    nums = [int(n) for n in re.findall(r'key: "' + letter + r'(\d+)"', text)]
    return max(nums, default=0) + 1


def bootstrap(text: str, first_id: str) -> str:
    """First run only: wrap the tracked cards and an empty moves block in markers.
    Every seed line from the first tracked card to the end of SEED_TASKS is replaced."""
    if CARDS_START in text:
        return text
    m = re.search(r'\n[^\n]*seed\(\d+, "' + re.escape(first_id) + r'"', text)
    if m is None:
        raise SystemExit(f"board_sync: first tracked card {first_id} not found in TaskBoard.tsx")
    start = m.start() + 1
    # a comment line directly above the first tracked card belongs to it; take it too
    prev = text.rfind("\n", 0, start - 1)
    if text[prev + 1:start].lstrip().startswith("//"):
        start = prev + 1
    end = text.index("\n];", start) + 1
    text = text[:start] + CARDS_START + "\n" + CARDS_END + "\n" + text[end:]
    mv = text.index("export const SEED_MOVES")
    close = text.index("\n];", mv) + 1
    return text[:close] + MOVES_START + "\n" + MOVES_END + "\n" + text[close:]


def write_block(t: str, start: str, end: str, lines: list[str]) -> str:
    """Put `lines` between a block's two marker lines."""
    a = t.index(start) + len(start)
    return t[:a] + ("\n" + "\n".join(lines) if lines else "") + "\n" + t[t.index(end):]


def apply(text: str, cards: list[dict], new_moves: list[tuple[str, str]], first_key: int,
          new_renames: list[tuple[str, str]] = (), first_rename: int = 1) -> str:
    """Rewrite both managed blocks. Returns the new file text (line endings as given)."""
    crlf = "\r\n" in text
    t = text.replace("\r\n", "\n")
    t = bootstrap(t, cards[0]["id"])
    body = "\n".join(card_line(c) for c in cards)
    a = t.index(CARDS_START) + len(CARDS_START)
    t = t[:a] + "\n" + body + "\n" + t[t.index(CARDS_END):]
    added = [f'  {{ key: "m{first_key + i}", id: {js(cid)}, column: {js(col)} }},' for i, (cid, col) in enumerate(new_moves)]
    t = write_block(t, MOVES_START, MOVES_END, existing_lines(t) + added)
    if new_renames and RENAMES_START not in t:
        raise SystemExit("board_sync: TaskBoard.tsx has no SEED_RENAMES block for the title changes")
    if RENAMES_START in t:
        renamed = [f'  {{ key: "r{first_rename + i}", id: {js(cid)}, from: {js(old)} }},' for i, (cid, old) in enumerate(new_renames)]
        t = write_block(t, RENAMES_START, RENAMES_END, existing_lines(t, RENAMES_START, RENAMES_END) + renamed)
    return t.replace("\n", "\r\n") if crlf else t


def git(*args: str, data: bytes | None = None) -> bytes:
    return subprocess.run(["git", *args], cwd=ROOT, input=data, capture_output=True, check=True).stdout


def jev_check(cards: list[dict]) -> None:
    sys.path.insert(0, str(Path.home() / ".claude" / "skills" / "jev"))
    import jev  # noqa: E402  (Andrew's local helper; sends only the card title and note)

    q = {"status": {"type": "choice",
                    "instructions": "One card on a software project's task board, with a note on its real state. Pick the column it belongs in now.",
                    "criteria": {"todo": "Not started: an idea, a plan, a finding, or waiting on the owner to act.",
                                 "doing": "Started and not finished, or built and waiting for the owner's feedback.",
                                 "done": "Finished and tested or delivered, nothing left to do."}}}
    for c in cards:
        if not c.get("recheck"):
            continue
        r, _ = jev.call({"state": {"item": c["title"], "note": c.get("note", "")}, "questions": q})
        a = r["answers"]["status"]
        flag = "" if a["choice"] == c["status"] else "   <-- differs"
        print(f"{c['id']}: tracker {c['status']}, Jev {a['choice']} ({a.get('confidence', 0):.2f}){flag}  {c['title']}")


def main() -> None:
    args = set(sys.argv[1:])
    tracker = json.loads(TRACKER.read_text(encoding="utf-8"))
    cards = tracker["cards"]
    for c in cards:
        if c["status"] not in COLUMNS:
            raise SystemExit(f"board_sync: {c['id']} has status {c['status']!r}")
        if c.get("pri") == 1:
            raise SystemExit(f"board_sync: {c['id']} has priority 1, which the taskBoard nextTask test forbids for seeds")
    ids = [c["id"] for c in cards]
    if len(ids) != len(set(ids)):
        raise SystemExit("board_sync: duplicate card id in the tracker")
    if "--jev" in args:
        jev_check(cards)
        return

    changed = [(c["id"], c["status"]) for c in cards if c.get("synced") and c["synced"] != c["status"]]
    renamed = [(c["id"], c["synced_title"]) for c in cards if c.get("synced_title") and c["synced_title"] != c["title"]]
    work = BOARD.read_text(encoding="utf-8")
    first_key = next_key_number(work, "m")
    first_rename = next_key_number(work, "r")
    if "--stage" in args:
        head = git("show", f"HEAD:{REL}").decode("utf-8")
        first_key = max(first_key, next_key_number(head, "m"))
        first_rename = max(first_rename, next_key_number(head, "r"))
    new_work = apply(work, cards, changed, first_key, renamed, first_rename)

    print(f"{len(cards)} tracked cards; {len(changed)} status moves: " + ", ".join(f"{i}->{c}" for i, c in changed))
    print(f"{len(renamed)} title changes: " + ", ".join(i for i, _ in renamed))
    if "--dry-run" in args:
        return
    BOARD.write_text(new_work, encoding="utf-8", newline="")
    if "--stage" in args:
        staged = apply(head, cards, changed, first_key, renamed, first_rename)
        blob = git("hash-object", "-w", "--stdin", data=staged.encode("utf-8")).decode().strip()
        git("update-index", "--cacheinfo", f"100644,{blob},{REL}")
        print("staged the board change on top of the committed file; nothing else in it is staged")
    for c in cards:
        c["synced"] = c["status"]
        c["synced_title"] = c["title"]
    TRACKER.write_text(json.dumps(tracker, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
