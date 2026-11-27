// The engine of a tour that teaches. Each step names one action, waits until the visitor does exactly that action, and
// then says in one line why it matters. A wrong entry never moves it on. The tour never acts for the visitor, so it
// never opens a menu, types, scrolls, or clicks. Only the outlined control takes input.
//
// Everything here is plain logic with no page and no framework. An overlay draws the card and the outline, and asks
// these rules what a step needs, what a press and a key may do, which buttons the card shows, and where the card sits.

export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

// What finishes a step. The right words in the outlined field, something now on the page (a list that opened),
// something gone from it (a list that shut), a choice in the address, or a page that opened.
export type Expect =
  | { kind: "typed"; text: string }
  | { kind: "open"; selector: string }
  | { kind: "shut"; selector: string }
  | { kind: "param"; key: string; value: string }
  | { kind: "path"; match: RegExp };

// One step. `target` is the one control the step is about (a CSS selector), and `kind` says whether the visitor types
// in it or presses it. `do` is the action in plain words (`doSmall` where a small screen words it differently),
// `expect` what counts as having done it, and `why` the line shown once it's done. A step with a target and no `expect`
// only shows something, and Next passes it. `after` is what the outline moves to once the step is done, and `clear` a
// region the card keeps off. `path` is the page the first step starts on. `chapter` is the chapter it belongs to,
// `only` keeps a step to a small screen or a wide one, and `hold` marks a step where the visitor has a list or a panel
// open that the step itself shuts, so the chapter can't be skipped from it.
export type TourStep = {
  id: string;
  chapter?: string;
  target: string | null;
  kind?: "text" | "press";
  do: string;
  doSmall?: string;
  why?: string;
  expect?: Expect;
  after?: string;
  clear?: string;
  // Controls inside the outlined one that the step isn't about. They take no press while the step waits.
  except?: string;
  // The outline stops flush on this side, where a neighbour sits right against the control.
  trim?: "right";
  path?: string;
  only?: "small" | "wide";
  hold?: boolean;
  // Things the card offers as buttons to try next (a last card). Each closes the tour and opens its address.
  tries?: Array<{ words: string; href: string }>;
  // The app's menu shuts as this step arrives, so a card that points at nothing stands alone.
  shutMenu?: boolean;
};

export type Chapter = { id: string; title: string };

// ---- the steps in use ----

// The steps for a wide screen or a small one.
export function stepsFor(all: TourStep[], wide: boolean): TourStep[] {
  return all.filter((s) => !s.only || s.only === (wide ? "wide" : "small"));
}

// A step that goes straight on once the visitor has done it, with no reason to read.
export const autoNext = (s: TourStep): boolean => !!s.expect && !s.why;

// Where the step in view sits. Which chapter of how many, and which step of that chapter. Nothing for a step outside
// every chapter (a welcome, a last card).
export function chapterAt(steps: TourStep[], view: number, chapters: Chapter[]): { index: number; count: number; title: string; step: number; steps: number } | null {
  const id = steps[view]?.chapter;
  const index = chapters.findIndex((c) => c.id === id);
  if (index < 0) return null;
  const mine = steps.filter((s) => s.chapter === id);
  return { index: index + 1, count: chapters.length, title: chapters[index].title, step: mine.indexOf(steps[view]) + 1, steps: mine.length };
}

// ---- what finishes a step ----

const plain = (v: string) => v.toLowerCase().replace(/\s+/g, " ");

// Words typed against the words wanted. Nothing yet, the start of them, exactly them, or something else. Case and
// spacing don't count.
export function typedState(value: string, want: string): "empty" | "partial" | "right" | "wrong" {
  const v = plain(value);
  const w = plain(want).trim();
  if (v.trim() === "") return "empty";
  if (v.trim() === w) return "right";
  return w.startsWith(v.trimStart()) ? "partial" : "wrong";
}

// What the overlay sees of the page. Where the visitor is, the words in the outlined field, and whether something is
// on the page.
export type Seen = { path: string; search: string; typed: string; has: (selector: string) => boolean };

// Whether the visitor has done exactly what the step asks.
export function stepDone(step: TourStep, seen: Seen): boolean {
  const e = step.expect;
  if (!e) return false;
  if (e.kind === "typed") return typedState(seen.typed, e.text) === "right";
  if (e.kind === "open") return seen.has(e.selector);
  if (e.kind === "shut") return !seen.has(e.selector);
  if (e.kind === "param") return (new URLSearchParams(seen.search).get(e.key) ?? "").split(",").includes(e.value);
  return e.match.test(seen.path);
}

// ---- moving between steps ----

// Where a step is. Looking for its control, waiting for the visitor, done, or unable to find its control.
export type Phase = "finding" | "waiting" | "done" | "missing";
export type TourAction = "next" | "back" | "close" | "chapter";

// Whether Next is available at the step in view. `frontier` is the furthest step reached, and a step before it is
// already done and can be passed again. A step that only shows something has nothing to do, so it can always be passed.
export function canNext(view: number, frontier: number, phase: Phase, steps: TourStep[]): boolean {
  if (view < frontier) return true;
  if (!steps[view].expect) return true;
  return phase === "done";
}

// The step in view and the furthest step reached after an action, or "end" when the tour closes. Back looks again at
// steps already done (it can't undo them), and never returns to the welcome. "chapter" skips to the next chapter's
// first step.
export function stepAfter(view: number, frontier: number, action: TourAction, steps: TourStep[]): { view: number; frontier: number } | "end" {
  if (action === "close") return "end";
  if (action === "back") return { view: Math.max(1, view - 1), frontier };
  if (action === "chapter") {
    const to = steps.findIndex((s, i) => i > frontier && s.chapter !== steps[frontier].chapter);
    return to < 0 ? "end" : { view: to, frontier: to };
  }
  if (view < frontier) return { view: view + 1, frontier };
  return frontier + 1 < steps.length ? { view: frontier + 1, frontier: frontier + 1 } : "end";
}

// The card's buttons. Next is always shown on a step and is unavailable until the step is done (canNext). A chapter can
// be skipped from the step the visitor has reached, unless it's the last chapter, or the visitor has a list or a panel
// open that the step itself shuts. A step that waits for a control that never comes can only close the tour.
export type TourButton = "not-now" | "start" | "skip" | "skip-chapter" | "back" | "next" | "finish" | "close";
export function buttonsFor(view: number, frontier: number, phase: Phase, steps: TourStep[]): TourButton[] {
  const s = steps[view];
  if (phase === "missing" && s.expect) return ["close"];
  if (view === 0) return ["not-now", "start"];
  // A last card, after the chapters. Nothing is left to skip.
  if (!s.chapter) return ["back", "finish"];
  const later = steps.some((x, i) => i > view && !!x.chapter && x.chapter !== s.chapter);
  return ["skip", ...(view === frontier && later && !s.hold ? (["skip-chapter"] as const) : []), ...(view > 1 ? (["back"] as const) : []), view === steps.length - 1 ? "finish" : "next"];
}

// ---- what a press and a key may do ----

// Where a press landed. A control inside the outlined one that the step isn't about (`except`) counts as the page, and
// so does everything while the outline is still on its way.
export function zoneOf(at: { card: boolean; target: boolean; except: boolean; moving: boolean }): "target" | "card" | "page" {
  if (at.card) return "card";
  return at.target && !at.except && !at.moving ? "target" : "page";
}

// Whether a press goes through. The control takes input only while its step waits for the visitor, and never on a step
// that only shows it.
export function allowsPointer(zone: "target" | "card" | "page", phase: Phase, look = false): boolean {
  if (zone === "card") return true;
  return zone === "target" && phase === "waiting" && !look;
}

// What a key does while the tour is open. `focus` is where the keyboard is. In the outlined field ("text"), on the
// outlined button, option, or link ("press"), on one of the card's buttons, or anywhere else. `act` is what the tour
// does, `toPage` whether the page hears the key at all, and `prevent` whether the browser's own action is stopped.
export type KeyRule = { act: TourAction | "tab" | "nudge" | null; toPage: boolean; prevent: boolean };
export function keyRule(k: { key: string; mod: boolean; focus: "text" | "press" | "button" | "other"; canNext: boolean; canBack: boolean }): KeyRule {
  if (k.key === "Escape") return { act: "close", toPage: false, prevent: true };
  // Tab is the tour's. It goes round the outlined control and the card's buttons, and nowhere else.
  if (k.key === "Tab") return { act: "tab", toPage: false, prevent: true };
  // A browser shortcut is the browser's. Paste and select all still work in the outlined field.
  if (k.mod) return { act: null, toPage: k.focus === "text", prevent: false };
  if (k.focus === "text") {
    // Enter would submit whatever is typed, so it does nothing. The right words finish the step.
    if (k.key === "Enter") return { act: null, toPage: false, prevent: true };
    return { act: null, toPage: true, prevent: false };
  }
  const press = k.key === "Enter" || k.key === " ";
  if (k.focus === "press" && press) return { act: null, toPage: true, prevent: false };
  // Enter or Space on one of the card's buttons presses that button, as the browser does it.
  if (k.focus === "button" && press) return { act: null, toPage: false, prevent: false };
  if (k.key === "ArrowRight" || k.key === "Enter") return { act: k.canNext ? "next" : "nudge", toPage: false, prevent: true };
  if (k.key === "ArrowLeft") return { act: k.canBack ? "back" : null, toPage: false, prevent: true };
  // Everything else stays off the page (its shortcuts, a list's arrow keys). The keys that scroll still scroll.
  return { act: null, toPage: false, prevent: false };
}

// Where Tab goes among `count` places from the one at `at` (-1 when the focus is on none of them), going round at the
// ends. Shift goes back. With nothing to reach, -1.
export function tabNext(count: number, at: number, back: boolean): number {
  if (count <= 0) return -1;
  if (at < 0) return back ? count - 1 : 0;
  return (at + (back ? -1 : 1) + count) % count;
}

// ---- the words ----

// A line for a fine pointer, where a press is a click.
export function wordsFor(line: string, fine: boolean): string {
  return fine ? line.replace(/\bTap\b/g, "Click").replace(/\btap\b/g, "click") : line;
}

// A step's line in pieces for the card. Each word, and each space as a piece of its own, so words can rise in boxes of
// their own and keep the spaces between them.
export function splitLine(text: string): string[] {
  return text.split(" ").flatMap((w, i) => (i === 0 ? [w] : [" ", w]));
}

// Where the visitor goes when they leave the tour before doing anything. Back to the page it opened on, if the tour
// moved away from it, so a first visit from a shared link ends on that link.
export function returnTo(start: string, now: string): string | null {
  return start && start !== now ? start : null;
}

// ---- where the card sits ----

const MARGIN = 16;
const GAP = 22;
// The room a docked card leaves for its arrow to the edge of the screen.
const CUE = 36;
// The widest column a page keeps its content in. The card stays inside it on a wide screen.
export const COLUMN = 1240;
// Below this width the card spans the screen and docks at the top or bottom.
export const NARROW = 760;

// Whether an element is off the screen, and which way the visitor scrolls to find it. `top` is where the page starts
// under a bar. Something half hidden behind the bar is above, too.
export function offscreen(target: Rect, view: Size, top = 0): "above" | "below" | null {
  if (target.y + target.height <= 0) return "above";
  if (top > 0 && target.y + target.height / 2 < top) return "above";
  if (target.y >= view.height) return "below";
  return null;
}

export type Placement = {
  side: "below" | "above" | "right" | "left" | "center" | "dock-bottom" | "dock-top" | "hold";
  card: Rect;
  // The leader line from the element's edge to the card's facing edge, or null when there's nothing to point at. With
  // `arrow` it runs the other way, from the card to the edge of the screen an off screen element lies beyond.
  leader: { from: Point; to: Point; arrow?: boolean } | null;
};

// The arrow toward an off screen element as an SVG path. Its line, then its head, two short strokes back from the tip.
export function cueFor(l: { from: Point; to: Point }): string {
  const back = l.to.y > l.from.y ? -8 : 8;
  return `M${l.from.x} ${l.from.y}L${l.to.x} ${l.to.y}M${l.to.x - 7} ${l.to.y + back}L${l.to.x} ${l.to.y}L${l.to.x + 7} ${l.to.y + back}`;
}

// A finished step with nothing left to outline (its list shut, or its page moved on). The card stays where it was,
// growing upward if its reason makes it taller, so the new page's first screen stays readable.
export function heldCard(was: Rect, height: number, view: Size): Placement {
  const y = Math.max(MARGIN, Math.min(was.y, view.height - height - MARGIN));
  return { side: "hold", card: { x: was.x, y, width: was.width, height }, leader: null };
}

// The tallest the card may be. The screen less its margins. A taller card scrolls its words inside itself.
export const cardMax = (view: Size): number => Math.max(0, view.height - MARGIN * 2);

const covered = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const around = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
};

// Where the card goes for an element on screen. Below it, or above it, never over it, with its leader running straight
// from the element to the card. `clear` is a region the card also keeps off (an open list, while one option in it is
// outlined). On a small screen the card spans the width. An element too tall for either gets the card beside it on a
// wide screen, and docked at the bottom of a small one (or the top, when the element starts in the lower half). An
// element off the screen gets the card docked on the side the visitor scrolls toward, with an arrow that way.
export function placeCard(target: Rect | null, card: Size, view: Size, clear?: Rect | null, top = 0): Placement {
  const phone = view.width < NARROW;
  const width = phone ? view.width - MARGIN * 2 : Math.min(card.width, view.width - MARGIN * 2);
  if (!target) {
    return { side: "center", card: { x: (view.width - width) / 2, y: Math.max(MARGIN, (view.height - card.height) / 2), width, height: card.height }, leader: null };
  }
  const cx = target.x + target.width / 2;
  const cy = target.y + target.height / 2;
  // On a wide screen the card stays inside the page's column, unless the element itself sits outside it.
  const column = Math.max(MARGIN, (view.width - COLUMN) / 2);
  const edge = target.x >= column && target.x + target.width <= view.width - column ? column : MARGIN;
  // A very wide element (a whole row) gets the card under its start, where its words are.
  const x = phone ? MARGIN : clamp(target.width > width * 2 ? target.x : cx - width / 2, edge, view.width - width - edge);
  const off = offscreen(target, view, top);
  if (off) {
    const below = off === "below";
    const y = below ? view.height - card.height - MARGIN - CUE : MARGIN + CUE;
    const mx = x + width / 2;
    return { side: below ? "dock-bottom" : "dock-top", card: { x, y, width, height: card.height }, leader: { from: { x: mx, y: below ? y + card.height : y }, to: { x: mx, y: below ? view.height - 8 : 8 }, arrow: true } };
  }
  // What the card keeps off. The element, and the region around it when there is one.
  const keep = clear ? around(target, clear) : target;
  // The leader leaves the element's own edge. On a wide element that is near its far end, away from the words that
  // start it, and on a small one its middle.
  const far = target.width > 96 ? target.x + target.width - 24 : cx;
  const lx = clamp(clamp(far, x + 24, x + width - 24), target.x, target.x + target.width);
  const bottom = keep.y + keep.height;
  if (bottom + GAP + card.height <= view.height - MARGIN) {
    const y = bottom + GAP;
    // No leader across a list or a panel that sits between the element and the card.
    const gap = bottom > target.y + target.height + 1;
    return { side: "below", card: { x, y, width, height: card.height }, leader: gap ? null : { from: { x: lx, y: target.y + target.height }, to: { x: lx, y } } };
  }
  if (keep.y - GAP - card.height >= MARGIN) {
    const y = keep.y - GAP - card.height;
    const gap = keep.y < target.y - 1;
    return { side: "above", card: { x, y, width, height: card.height }, leader: gap ? null : { from: { x: lx, y: target.y }, to: { x: lx, y: y + card.height } } };
  }
  if (phone) {
    // Docked at the top or the bottom, on the side that hides less of the element itself.
    const atTop = { x, y: MARGIN, width, height: card.height };
    const atBottom = { x, y: view.height - card.height - MARGIN, width, height: card.height };
    const hidTop = covered(atTop, target);
    const hidBottom = covered(atBottom, target);
    const low = hidTop === hidBottom ? keep.y > view.height / 2 : hidTop < hidBottom;
    return { side: low ? "dock-top" : "dock-bottom", card: low ? atTop : atBottom, leader: null };
  }
  // A tall element. Beside it, on whichever side has room.
  const y = clamp(cy - card.height / 2, MARGIN, view.height - card.height - MARGIN);
  const ly = clamp(clamp(cy, y + 20, y + card.height - 20), target.y, target.y + target.height);
  const right = keep.x + keep.width;
  if (right + GAP + width <= view.width - MARGIN) {
    return { side: "right", card: { x: right + GAP, y, width, height: card.height }, leader: { from: { x: target.x + target.width, y: ly }, to: { x: right + GAP, y: ly } } };
  }
  if (keep.x - GAP - width >= MARGIN) {
    return { side: "left", card: { x: keep.x - GAP - width, y, width, height: card.height }, leader: { from: { x: target.x, y: ly }, to: { x: keep.x - GAP, y: ly } } };
  }
  // Nowhere clear. The bottom of the screen, over the lower part of the element.
  return { side: "below", card: { x, y: view.height - card.height - MARGIN, width, height: card.height }, leader: null };
}

// ---- the motion ----

// The easing cubic-bezier(0.22, 1, 0.36, 1). Quick off the mark and a long settle. Worked out here so an overlay can
// move things frame by frame.
const X1 = 0.22;
const Y1 = 1;
const X2 = 0.36;
const Y2 = 1;
const bez = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
const bezSlope = (t: number, a: number, b: number) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t;

export function rigEase(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Newton's method for the curve's t at this x, with halving as the fallback.
  let t = x;
  for (let i = 0; i < 8; i++) {
    const dx = bez(t, X1, X2) - x;
    if (Math.abs(dx) < 1e-6) return bez(t, Y1, Y2);
    const d = bezSlope(t, X1, X2);
    if (Math.abs(d) < 1e-6) break;
    t -= dx / d;
  }
  let lo = 0;
  let hi = 1;
  t = x;
  for (let i = 0; i < 30; i++) {
    const v = bez(t, X1, X2);
    if (Math.abs(v - x) < 1e-6) break;
    if (v < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return bez(t, Y1, Y2);
}

// A rectangle part of the way from one to another.
export const between = (a: Rect, b: Rect, p: number): Rect => ({
  x: a.x + (b.x - a.x) * p,
  y: a.y + (b.y - a.y) * p,
  width: a.width + (b.width - a.width) * p,
  height: a.height + (b.height - a.height) * p,
});
