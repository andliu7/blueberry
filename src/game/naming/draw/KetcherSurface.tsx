/**
 * The Ketcher board as a DrawSurface (surface.ts), with a keypad made for
 * drawing a molecule from its name.
 *
 * WHY THIS IS NOT THE LESSON'S DrawEditor (beats/draw/DrawEditor.tsx). That
 * editor draws a reaction product: it needs charges and wedges, and its atom
 * keys change the atom you tap. A name question needs the opposite set
 * (round 1 critic, 22 Dec):
 *
 *   - O, N and Br ADD an atom to the carbon you tap. Drawing the chain and
 *     then tapping the end carbon with O lit gives the alcohol, not a chain
 *     one carbon shorter with an oxygen in it.
 *   - Three ring keys: five ring, six ring and benzene. Every ring name in
 *     the set is on one of them (ringTemplates.generated.ts, written by RDKit).
 *   - No charge, wedge or dash keys. No name here has a charge or a wedge.
 *
 * The keys talk to Ketcher's editor directly (editor.tool) instead of
 * pressing Ketcher's hidden buttons, so there is no flyout to open and
 * nothing to wait for. Ketcher is still the only thing that draws.
 *
 * THE "CHECK NEVER COMES BACK" BUG, AND ITS CAUSE. In dev, React StrictMode
 * runs Ketcher's set-up twice: it builds an editor, tears it down (which
 * stops that editor's chemistry worker), and builds a second one. Both report
 * in through onInit. If the torn-down one reported last, every later read
 * went to a worker that no longer exists and never answered. So this file
 * keeps every editor that reports in and always reads from the one that is
 * still on the page (live). The question also gives up on a read after five
 * seconds (NameDrawQuestion.tsx), so Check can never sit on "Checking".
 *
 * ROUND 2 (critic, 22 Dec). Four things a phone needs that Ketcher does not do:
 *
 *   - THE DRAWING STAYS ON THE BOARD. Ketcher grows a chain to the right, so
 *     a chain started mid-board ran off the edge, where no tap could reach
 *     its end. After every edit, if an atom is near the edge, the drawing is
 *     moved back to the middle, and made smaller if it has outgrown the board (fit).
 *   - A FINGER DRAG DRAWS. Ketcher listens for the mouse only. A browser turns
 *     a tap into mouse events on its own but never a drag, so a finger's
 *     touches are handed to Ketcher as mouse events here.
 *   - A BOND KEY SETS, IT DOES NOT STEP. Ketcher's bond tool steps a tapped
 *     bond single to double to triple. Here the single key makes a tapped
 *     bond single, the double key double, the triple key triple.
 *   - NO HIDDEN KEYBOARD KEYS. Ketcher's hotkeys ("o" swaps the atom under
 *     the pointer for oxygen, "+" adds a charge) are kept from it. Only undo
 *     and redo get through.
 *
 * Default export so surface.ts can React.lazy it. This file is the only one
 * in naming/draw that pulls Ketcher in (about 19MB with its Indigo WASM).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Editor } from "ketcher-react";
import { StandaloneStructServiceProvider } from "ketcher-standalone";
import { CoordinateTransformation, fromBondAddition, fromBondsAttrs, fromMultipleMove, ketcherProvider, MolSerializer, Vec2, type Ketcher } from "ketcher-core";
import "ketcher-react/dist/index.css";
import "@/components/ui/ketcher-overrides.css";

import { planFit } from "./fit";
import { Keypad, type BondKey, type Key, type ToolId } from "./Keypad";
import { RING_TEMPLATES } from "./ringTemplates.generated";
import type { DrawSurfaceProps, DrawSurfaceReader } from "./surface";

const BOND_ORDER: Readonly<Record<BondKey, number>> = { single: 1, double: 2, triple: 3 };
const ATOMS: readonly string[] = ["Br", "O", "N"];
const BONDS: readonly string[] = ["single", "double", "triple"];

/** Ketcher's render settings: skeletal style, a label only on N, O and Br, and no "Chiral" flag text. */
const LOOK = { showHydrogenLabels: "Hetero", showStereoFlags: false };

/** One bond length for the "Yours" picture. */
const PICTURE = { outputFormat: "svg", "bond-length": 32, "bond-length-unit": "px" } as const;

/** On a touch screen the board is drawn larger, so two bonded atoms are about 48px apart: a finger can pick one. */
const TOUCH_ZOOM = 1.2;

/** A finger has to travel this far, in px, before a touch counts as a drag and not a tap. */
const TAP_SLOP = 10;

/** How long one read of the board may take before it is asked again, in ms. */
const ASK_MS = 1500;
/** How many times the board is asked for an InChI before Check gives up. Three asks of ASK_MS fit inside READ_TIMEOUT_MS. */
const ASKS = 3;

/**
 * One read of the board: its answer, or null if it threw or did not answer
 * within `ms`. A read that answers late is dropped, never used for a later ask.
 */
async function askWithin(read: () => Promise<string>, ms: number): Promise<string | null> {
  let timer = 0;
  try {
    return await Promise.race([read().catch(() => null), new Promise<null>((done) => (timer = window.setTimeout(() => done(null), ms)))]);
  } finally {
    window.clearTimeout(timer);
  }
}

/** The size a fresh board is drawn at. */
const startZoom = () => (window.matchMedia("(pointer: coarse)").matches ? TOUCH_ZOOM : 1);

/** The parts of Ketcher's editor this file uses. Ketcher's own type for it leaves most of them out. */
interface BoardEditor {
  tool(name: string, opts: unknown): unknown;
  struct(): {
    isBlank(): boolean;
    readonly atoms: Map<number, { readonly pp: Vec2 }>;
    readonly bonds: Map<number, { readonly type: number; readonly stereo: number }>;
  };
  struct(value: null): unknown;
  undo(): void;
  historySize(): { readonly undo: number };
  clearHistory(): void;
  zoom(value?: number): number;
  centerStruct(): void;
  hover(target: null): void;
  selection(target: null): unknown;
  update(action: unknown, ignoreHistory?: boolean): void;
  findItem(event: MouseEvent, maps: readonly string[]): { readonly map: string; readonly id: number } | null;
  setOptions(options: string): unknown;
  readonly hoverIcon?: { hide(): void };
  readonly render: Parameters<typeof CoordinateTransformation.modelToView>[1] & {
    readonly ctab: Parameters<typeof fromBondAddition>[0] & {
      // Ketcher's drawn atoms and bonds. setHover(false) takes the green hover mark off one.
      readonly atoms: Map<number, { setHover(on: boolean, render: unknown): void }>;
      readonly bonds: Map<number, { setHover(on: boolean, render: unknown): void }>;
    };
    readonly clientArea: HTMLElement;
  };
}

const editorOf = (ketcher: Ketcher) => ketcher.editor as unknown as BoardEditor;

/** Put one tool in Ketcher's hand. */
function hand(editor: BoardEditor, tool: ToolId) {
  if (tool === "single" || tool === "double" || tool === "triple") editor.tool("bond", { type: BOND_ORDER[tool], stereo: 0 });
  else if (tool === "ring5" || tool === "ring6" || tool === "benzene") editor.tool("template", { struct: new MolSerializer().deserialize(RING_TEMPLATES[tool].molfile) });
  else if (tool === "erase") editor.tool("eraser", 1);
  else editor.tool("atom", { label: tool });
}

/**
 * Put this editor back in Ketcher's registry if it has fallen out. In dev,
 * StrictMode's second set-up can leave the live editor out of the registry,
 * and every read then throws "couldnt find ketcher instance".
 */
function registered(ketcher: Ketcher) {
  try {
    ketcherProvider.getKetcher(ketcher.id);
  } catch {
    ketcherProvider.addKetcherInstance(ketcher);
  }
  return ketcher;
}

export default function KetcherSurface({ onReady, onEdit, locked = false, coveredBelow = 0 }: DrawSurfaceProps) {
  // One provider per board (a shared one deadlocks: see components/ui/molecule-canvas.tsx).
  const structServiceProvider = useMemo(() => new StandaloneStructServiceProvider(), []);
  // A ref is React's handle on the real DOM node, here the box the board is drawn in.
  const box = useRef<HTMLDivElement | null>(null);
  // Every editor that has reported in. See the header for why there can be two.
  const editors = useRef<Ketcher[]>([]);
  // Which key is lit. The board opens on the single bond.
  const [tool, setTool] = useState<ToolId>("single");
  // The same value in a ref, so the board's event listeners read the tool of this moment.
  const toolNow = useRef<ToolId>("single");
  // The question's onEdit of this render, for the same reason.
  const onEditNow = useRef(onEdit);
  onEditNow.current = onEdit;
  // How many px at the bottom of the board a verdict tray hides right now.
  const covered = useRef(coveredBelow);
  covered.current = coveredBelow;

  /** The editor that is on the page right now, or null before the board has loaded. */
  const live = (): Ketcher | null => {
    for (let i = editors.current.length - 1; i >= 0; i--) {
      const ketcher = editors.current[i]!;
      if (editorOf(ketcher).render.clientArea.isConnected) return ketcher;
    }
    return null;
  };

  const pick = (next: ToolId) => {
    toolNow.current = next;
    setTool(next);
    const ketcher = live();
    if (ketcher !== null) hand(editorOf(ketcher), next);
  };

  /**
   * Keep the whole drawing on the board. If any atom is near the board's
   * edge, or past it, the drawing goes back to the middle. If it is too big
   * for the board it is first made smaller (fit.ts has the numbers). Moving
   * it is not a step the student took, so it is kept out of Undo
   * (centerStruct does that).
   *
   * While a verdict tray lies over the bottom of the board, only the part
   * above the tray counts as board, and the drawing is centered there, so a
   * verdict never hides the drawing it is about (round 3 critic).
   */
  const fit = () => {
    const ketcher = live();
    if (ketcher === null) return;
    try {
      const editor = editorOf(ketcher);
      const struct = editor.struct();
      if (struct.isBlank()) return;
      const area = editor.render.clientArea.getBoundingClientRect();
      const below = Math.max(0, Math.min(covered.current, area.height / 2));
      const drawn = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      struct.atoms.forEach((atom) => {
        const at = CoordinateTransformation.modelToView(atom.pp, editor.render);
        drawn.left = Math.min(drawn.left, at.x);
        drawn.right = Math.max(drawn.right, at.x);
        drawn.top = Math.min(drawn.top, at.y);
        drawn.bottom = Math.max(drawn.bottom, at.y);
      });
      const plan = planFit(drawn, area.width, area.height - below, editor.zoom());
      if (!plan.recenter) return;
      if (plan.zoom !== null) editor.zoom(plan.zoom);
      editor.centerStruct();
      if (below > 0) {
        // centerStruct centers on the whole board. Lift the drawing by half
        // the covered band, measured in Ketcher's own units: how far one unit
        // down the page moves an atom on screen, at this zoom.
        const ids = Array.from(struct.atoms.keys());
        const anyAtom = struct.atoms.get(ids[0]!)!.pp;
        const perUnit = CoordinateTransformation.modelToView(anyAtom.add(new Vec2(0, 1)), editor.render).y - CoordinateTransformation.modelToView(anyAtom, editor.render).y;
        if (perUnit !== 0) editor.update(fromMultipleMove(editor.render.ctab, { atoms: ids }, new Vec2(0, -below / 2 / perUnit)), true);
      }
      editor.hover(null);
      editor.selection(null);
    } catch (error) {
      // A drawing left off-center is better than a board that stops working.
      console.warn("[name-draw] could not recenter the drawing", error);
    }
  };

  /** Take Ketcher's green hover and selection marks off the atoms. */
  const calm = () => {
    const ketcher = live();
    if (ketcher === null) return;
    try {
      const editor = editorOf(ketcher);
      editor.hover(null);
      editor.selection(null);
      // hover(null) clears only the mark the tool in hand set. A mark set
      // under an earlier tool stayed on the board (round 3 critic, desktop),
      // so every atom and bond is told it is not hovered.
      editor.render.ctab.atoms.forEach((atom) => atom.setHover(false, editor.render));
      editor.render.ctab.bonds.forEach((bond) => bond.setHover(false, editor.render));
      // The small letter an atom key hangs by the pointer.
      editorOf(ketcher).hoverIcon?.hide();
    } catch {
      // Marks left on the board are a blemish, not a failure.
    }
  };

  const press = (key: Key) => {
    const ketcher = live();
    if (key.id === "undo") {
      if (ketcher !== null && editorOf(ketcher).historySize().undo > 0) editorOf(ketcher).undo();
      fit();
      onEdit();
    } else if (key.id === "clear") {
      if (ketcher !== null && !editorOf(ketcher).struct().isBlank()) editorOf(ketcher).struct(null);
      // An empty board goes back to full size.
      if (ketcher !== null) editorOf(ketcher).zoom(startZoom());
      onEdit();
    } else pick(key.id);
  };

  // The reader the question holds. It is made once and looks up the live
  // editor on every call, so it stays good however often Ketcher sets up.
  const reader = useMemo<DrawSurfaceReader>(
    () => ({
      inchi: async () => {
        const ketcher = live();
        if (ketcher === null) return null;
        calm();
        // Indigo throws on an empty board, which is "nothing drawn", not a
        // miss. It can also throw once on a real drawing, or (dev only, about
        // 3 checks in 100, round 3 critic) never answer at all. So each ask
        // gets ASK_MS; a throw, a silence or an answer that is not an InChI
        // is asked again, up to ASKS times, which stays inside the question's
        // own five second limit. Only a board with no SMILES is called empty.
        for (let attempt = 0; attempt < ASKS; attempt++) {
          const answer = await askWithin(() => registered(ketcher).getInchi(), ASK_MS);
          if (answer !== null && answer.startsWith("InChI=")) return answer;
          if (answer !== null) console.warn("[name-draw] the board answered with something that is not an InChI; asking again");
        }
        const smiles = await askWithin(() => ketcher.getSmiles(), ASK_MS);
        if (smiles === null) return null;
        return smiles.trim() === "" ? "" : null;
      },
      // Through SMILES, not the molfile, so Indigo lays the drawing out afresh
      // and "Yours" sits beside the answer at the same scale.
      picture: async () => {
        const ketcher = live();
        if (ketcher === null) return null;
        try {
          const blob = await registered(ketcher).generateImage(await registered(ketcher).getSmiles(), PICTURE);
          return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await blob.text())}`;
        } catch {
          return null;
        }
      },
      clear: () => {
        const ketcher = live();
        if (ketcher !== null) {
          const editor = editorOf(ketcher);
          if (!editor.struct().isBlank()) editor.struct(null);
          // The next name starts with nothing to undo back to, and at full size.
          editor.clearHistory();
          editor.zoom(startZoom());
        }
        pick("single");
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the helpers above read refs only, so the first ones made stay correct
    [],
  );

  // useEffect runs after the box is on the page. The listeners are put on the
  // box in the capture phase, which means they hear a press before Ketcher does.
  useEffect(() => {
    const el = box.current;
    if (el === null) return undefined;
    let swallowClick = false;

    // AN ATOM KEY ADDS. With O, N or Br lit, a press on an atom grows a new
    // single bond from it to the new atom, at the angle Ketcher would pick
    // for a bond. Ketcher's own atom tool would change the pressed atom
    // instead, so the press is kept from it. A press on empty board is left
    // to Ketcher, which places the atom on its own.
    //
    // A BOND KEY SETS A TAPPED BOND TO ITS OWN ORDER. Ketcher would step the
    // bond up one order on every tap, so a finger that slips off an atom onto
    // the bond beside it turned a chain into an alkene. That press is kept
    // from Ketcher too, and the bond is given the lit key's order.
    const down = (event: MouseEvent) => {
      swallowClick = false;
      const label = toolNow.current;
      const ketcher = live();
      if (ketcher === null || event.button !== 0) return;
      const editor = editorOf(ketcher);
      if (BONDS.includes(label)) {
        const onBond = editor.findItem(event, ["atoms", "bonds"]);
        if (onBond === null || onBond.map !== "bonds") return;
        event.stopPropagation();
        event.preventDefault();
        swallowClick = true;
        const order = BOND_ORDER[label as BondKey];
        const bond = editor.struct().bonds.get(onBond.id);
        if (bond !== undefined && (bond.type !== order || bond.stereo !== 0)) {
          const attrs = { type: order, stereo: 0 } as unknown as Parameters<typeof fromBondsAttrs>[2];
          editor.update(fromBondsAttrs(editor.render.ctab, onBond.id, attrs));
        }
        editor.hover(null);
        return;
      }
      if (!ATOMS.includes(label)) return;
      const hit = editor.findItem(event, ["atoms"]);
      if (hit === null || hit.map !== "atoms") return;
      event.stopPropagation();
      event.preventDefault();
      swallowClick = true;
      const end = { label } as unknown as Parameters<typeof fromBondAddition>[3];
      editor.update(fromBondAddition(editor.render.ctab, { type: 1, stereo: 0 }, hit.id, end)[0]);
      editor.hover(null);
    };
    const click = (event: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.stopPropagation();
    };
    // A finger never "leaves" an atom the way a mouse does, so Ketcher's hover
    // mark would stay on the last atom touched. Take it off once the touch ends.
    const up = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") window.setTimeout(calm, 120);
    };

    // AFTER EVERY EDIT: tell the question, and keep the drawing on the board.
    // Ketcher finishes a bond on mouseup, on the document, so this waits one
    // turn of the event loop for it. A press that began off the board is not an edit.
    let pressed = false;
    const began = () => {
      pressed = true;
    };
    const edited = () =>
      window.setTimeout(() => {
        fit();
        onEditNow.current();
      }, 0);
    const ended = () => {
      if (!pressed) return;
      pressed = false;
      edited();
    };

    // A FINGER DRAG DRAWS. One finger's touches become the mouse events
    // Ketcher listens for: down where the finger lands, moves once it has
    // travelled TAP_SLOP (Ketcher draws on the first move, so a tap that
    // wobbles must not send one), up where it lifts, and a click if it never
    // travelled. preventDefault keeps the browser from sending its own mouse
    // events for the same tap, and from scrolling the page under a drag.
    //
    // The lift is listened for on the very element the finger landed on, not
    // on the board: Ketcher redraws its picture after an edit, the element
    // touched is thrown away, and a browser sends the rest of a touch to that
    // thrown-away element only. From there nothing bubbles up to the board.
    let finger: { id: number; x: number; y: number; target: Element; area: Element; dragging: boolean } | null = null;
    //
    // A move or lift goes to the element under the finger at that moment, not
    // the one first touched (round 3 critic). Ketcher picks the atom a drag
    // ends on from the element the mouse event arrives at, so a drag sent to
    // the first element could never join two atoms already on the board: a
    // ring closed by hand looked closed and was read as an open chain.
    const mouse = (type: string, touch: Touch, buttons: number) => {
      if (finger === null) return;
      // An element that has left the page cannot pass an event up; the board's own area stands in for it.
      const first = finger.target.isConnected ? finger.target : finger.area;
      const under = type === "mousedown" ? null : document.elementFromPoint(touch.clientX, touch.clientY);
      const target = under !== null && finger.area.contains(under) ? under : first;
      target.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: touch.clientX, clientY: touch.clientY, screenX: touch.screenX, screenY: touch.screenY, button: 0, buttons }),
      );
    };
    const mine = (event: TouchEvent) => {
      if (finger === null) return null;
      for (const touch of Array.from(event.changedTouches)) if (touch.identifier === finger.id) return touch;
      return null;
    };
    const touchMove = (event: TouchEvent) => {
      const touch = mine(event);
      if (finger === null || touch === null) return;
      if (event.cancelable) event.preventDefault();
      if (!finger.dragging && Math.hypot(touch.clientX - finger.x, touch.clientY - finger.y) < TAP_SLOP) return;
      finger.dragging = true;
      mouse("mousemove", touch, 1);
    };
    const touchEnd = (event: TouchEvent) => {
      const touch = mine(event);
      if (finger === null || touch === null) return;
      if (event.cancelable) event.preventDefault();
      const tapped = !finger.dragging && event.type === "touchend";
      mouse("mouseup", touch, 0);
      if (tapped) mouse("click", touch, 0);
      letGo();
      window.setTimeout(calm, 120);
    };
    const letGo = () => {
      if (finger === null) return;
      finger.target.removeEventListener("touchmove", touchMove as EventListener);
      finger.target.removeEventListener("touchend", touchEnd as EventListener);
      finger.target.removeEventListener("touchcancel", touchEnd as EventListener);
      finger = null;
    };
    const touchStart = (event: TouchEvent) => {
      const ketcher = live();
      const touch = event.changedTouches[0];
      if (ketcher === null || touch === undefined || !(event.target instanceof Element)) return;
      const area = editorOf(ketcher).render.clientArea;
      if (!area.contains(event.target)) return;
      if (event.cancelable) event.preventDefault();
      // A finger whose lift was never heard is forgotten once no other finger is down.
      if (finger !== null && event.touches.length === 1) letGo();
      // A second finger is not a drawing gesture. It is ignored; the first carries on.
      if (finger !== null) return;
      finger = { id: touch.identifier, x: touch.clientX, y: touch.clientY, target: event.target, area, dragging: false };
      finger.target.addEventListener("touchmove", touchMove as EventListener, { passive: false });
      finger.target.addEventListener("touchend", touchEnd as EventListener, { passive: false });
      finger.target.addEventListener("touchcancel", touchEnd as EventListener, { passive: false });
      mouse("mousemove", touch, 0);
      mouse("mousedown", touch, 1);
    };

    // NO HIDDEN KEYBOARD KEYS. Ketcher's hotkeys change the atom under the
    // pointer ("o", "n", "+", "-") and switch tools the keypad does not have.
    // A key press is stopped here, before it reaches Ketcher, unless it is
    // undo or redo. Stopping it from Ketcher does not stop the browser: Tab
    // still moves focus and Enter still presses a key.
    const keyDown = (event: KeyboardEvent) => {
      const letter = event.key.toLowerCase();
      const undoOrRedo = (event.ctrlKey || event.metaKey) && !event.altKey && (letter === "z" || letter === "y");
      if (undoOrRedo) edited();
      else event.stopPropagation();
    };

    el.addEventListener("mousedown", began, true);
    el.addEventListener("mousedown", down, true);
    el.addEventListener("click", click, true);
    el.addEventListener("pointerup", up);
    el.addEventListener("touchstart", touchStart, { passive: false });
    el.addEventListener("keydown", keyDown, true);
    document.addEventListener("mouseup", ended);
    // A BOARD THAT CHANGES SIZE (a phone turned on its side) may leave the
    // drawing off it. Ketcher works out its own new size from a resize
    // observer of its own, which hears the change after this one, so a fit
    // made at once still measured the old board and did nothing (round 3
    // critic: hexane drawn low, phone turned, board blank). So the fit waits
    // two frames, and runs once more after Ketcher's throttled resize.
    let frame = 0;
    let later = 0;
    const refit = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(later);
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => fit());
      });
      later = window.setTimeout(fit, 250);
    };
    const sized = new ResizeObserver(refit);
    sized.observe(el);
    return () => {
      el.removeEventListener("mousedown", began, true);
      el.removeEventListener("mousedown", down, true);
      el.removeEventListener("click", click, true);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("touchstart", touchStart);
      letGo();
      el.removeEventListener("keydown", keyDown, true);
      document.removeEventListener("mouseup", ended);
      sized.disconnect();
      window.cancelAnimationFrame(frame);
      window.clearTimeout(later);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- live and calm read refs only
  }, []);

  // A verdict tray arrived or went: keep the drawing in the part of the board
  // that still shows. Two frames, so the tray has its height first.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => window.requestAnimationFrame(fit));
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fit reads refs only
  }, [coveredBelow]);

  // A settled answer is not a drawing in progress: take the marks off it.
  useEffect(() => {
    if (locked) calm();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- calm reads refs only
  }, [locked]);

  return (
    <div className="name-draw__surface">
      <Keypad tool={tool} disabled={locked} onPress={press} />
      <div className={`draw-beat__editor${locked ? " name-draw__board--locked" : ""}`} ref={box}>
        <Editor
          staticResourcesUrl=""
          structServiceProvider={structServiceProvider}
          disableMacromoleculesEditor
          errorHandler={(message: string) => console.error("[ketcher]", message)}
          onInit={(ketcher: Ketcher) => {
            editors.current.push(ketcher);
            // Ketcher picks its own starting tool a moment after onInit, so the
            // board's tool goes in after that, and only then is the board ready.
            window.setTimeout(() => {
              // An editor StrictMode has already torn down says nothing.
              if (live() !== ketcher) return;
              const editor = editorOf(ketcher);
              try {
                editor.setOptions(JSON.stringify(LOOK));
                editor.zoom(startZoom());
              } catch (error) {
                // A Ketcher without these options still draws, with its own labels and size.
                console.warn("[name-draw] could not set the board's look", error);
              }
              hand(editor, toolNow.current);
              // Ketcher's hidden copy-and-paste box was a tab stop with no
              // name (round 3 critic). Ketcher still focuses it itself on a
              // press, so undo keys keep working; Tab just passes it by.
              box.current?.querySelectorAll<HTMLTextAreaElement>("textarea.cliparea, textarea[class*='cliparea']").forEach((area) => {
                area.tabIndex = -1;
                area.setAttribute("aria-label", "Drawing board");
              });
              onReady(reader);
            }, 300);
          }}
        />
      </div>
    </div>
  );
}
