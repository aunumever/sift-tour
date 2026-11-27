// The engine's rules, held with a small made up tour. A step names one action, waits until the visitor does exactly
// that, and never moves on for a wrong entry. Only the outlined control takes input.
import { describe, expect, test } from "bun:test";
import {
  allowsPointer,
  autoNext,
  between,
  buttonsFor,
  canNext,
  cardMax,
  chapterAt,
  cueFor,
  heldCard,
  keyRule,
  NARROW,
  offscreen,
  placeCard,
  returnTo,
  rigEase,
  splitLine,
  stepAfter,
  stepDone,
  stepsFor,
  tabNext,
  typedState,
  wordsFor,
  zoneOf,
  type Chapter,
  type Rect,
  type Seen,
  type TourStep,
} from "../src/index";

const CHAPTERS: Chapter[] = [
  { id: "find", title: "Find" },
  { id: "keep", title: "Keep" },
];

const ALL: TourStep[] = [
  { id: "welcome", target: null, do: "Welcome. You do each step yourself." },
  { id: "type", chapter: "find", target: "#box", kind: "text", do: "Type red apples in the box.", expect: { kind: "typed", text: "red apples" }, why: "Plain words find things." },
  { id: "open-menu", chapter: "find", only: "small", target: "#menu-button", kind: "press", do: "Tap Menu.", expect: { kind: "open", selector: "#menu" } },
  { id: "list", chapter: "find", target: "#list-button", kind: "press", do: "Tap the list.", expect: { kind: "open", selector: "#list" }, why: "The list narrows it.", hold: true },
  { id: "pick", chapter: "find", target: "#green", kind: "press", do: "Tap Green.", expect: { kind: "param", key: "colour", value: "green" }, why: "One choice at a time." },
  { id: "shut", chapter: "find", target: "#done", kind: "press", do: "Tap Done.", expect: { kind: "shut", selector: "#list" }, why: "The list is out of the way." },
  { id: "look", chapter: "keep", target: "#facts", do: "This card lists the facts." },
  { id: "go", chapter: "keep", target: "#link", kind: "press", do: "Tap the link.", expect: { kind: "path", match: /^\/saved$/ }, why: "Saved things live here." },
  { id: "end", target: null, do: "That is all of it." },
];
const WIDE = stepsFor(ALL, true);
const SMALL = stepsFor(ALL, false);
const at = (id: string, steps = WIDE) => steps.findIndex((s) => s.id === id);
const seen = (over: Partial<Seen> = {}): Seen => ({ path: "/", search: "", typed: "", has: () => false, ...over });

describe("the steps in use", () => {
  test("a step kept to a small screen is left out on a wide one, and the other way round", () => {
    expect(WIDE.map((s) => s.id)).not.toContain("open-menu");
    expect(SMALL.map((s) => s.id)).toContain("open-menu");
    expect(stepsFor([{ id: "a", target: null, do: "A", only: "wide" }], false)).toEqual([]);
  });

  test("a step with something to do and no reason to read goes straight on", () => {
    expect(autoNext(SMALL[at("open-menu", SMALL)])).toBe(true);
    expect(autoNext(WIDE[at("type")])).toBe(false);
    expect(autoNext(WIDE[at("look")])).toBe(false);
  });

  test("the card knows which chapter and which step of it, and the welcome and the last card have none", () => {
    expect(chapterAt(WIDE, at("type"), CHAPTERS)).toEqual({ index: 1, count: 2, title: "Find", step: 1, steps: 4 });
    expect(chapterAt(WIDE, at("go"), CHAPTERS)).toEqual({ index: 2, count: 2, title: "Keep", step: 2, steps: 2 });
    expect(chapterAt(WIDE, 0, CHAPTERS)).toBeNull();
    expect(chapterAt(WIDE, WIDE.length - 1, CHAPTERS)).toBeNull();
  });
});

describe("a wrong entry never moves the tour on", () => {
  test("nothing, part of it, exactly it, and anything else", () => {
    expect(typedState("", "red apples")).toBe("empty");
    expect(typedState("   ", "red apples")).toBe("empty");
    expect(typedState("red a", "red apples")).toBe("partial");
    expect(typedState("  RED   Apples ", "red apples")).toBe("right");
    expect(typedState("red apples pie", "red apples")).toBe("wrong");
    expect(typedState("apples", "red apples")).toBe("wrong");
  });

  test("each kind of step is done only by exactly what it asks for", () => {
    const type = WIDE[at("type")];
    expect(stepDone(type, seen({ typed: "red" }))).toBe(false);
    expect(stepDone(type, seen({ typed: "Red apples" }))).toBe(true);
    const list = WIDE[at("list")];
    expect(stepDone(list, seen())).toBe(false);
    expect(stepDone(list, seen({ has: (s) => s === "#list" }))).toBe(true);
    const pick = WIDE[at("pick")];
    expect(stepDone(pick, seen({ search: "?colour=blue" }))).toBe(false);
    expect(stepDone(pick, seen({ search: "?colour=blue,green" }))).toBe(true);
    const shut = WIDE[at("shut")];
    expect(stepDone(shut, seen({ has: () => true }))).toBe(false);
    expect(stepDone(shut, seen())).toBe(true);
    const go = WIDE[at("go")];
    expect(stepDone(go, seen({ path: "/saved/1" }))).toBe(false);
    expect(stepDone(go, seen({ path: "/saved" }))).toBe(true);
    // A step that only shows something is never finished by the page.
    expect(stepDone(WIDE[0], seen({ has: () => true }))).toBe(false);
    expect(stepDone(WIDE[at("look")], seen({ has: () => true }))).toBe(false);
  });
});

describe("moving between steps", () => {
  test("Next is unavailable until the step is done, and open on a step that only shows something", () => {
    const n = at("type");
    expect(canNext(n, n, "waiting", WIDE)).toBe(false);
    expect(canNext(n, n, "finding", WIDE)).toBe(false);
    expect(canNext(n, n, "done", WIDE)).toBe(true);
    expect(canNext(0, 0, "waiting", WIDE)).toBe(true);
    expect(canNext(at("look"), at("look"), "missing", WIDE)).toBe(true);
    // A step already passed can be passed again.
    expect(canNext(n, n + 2, "waiting", WIDE)).toBe(true);
  });

  test("Next goes one step on, Back one step back and never to the welcome, and neither skips a step", () => {
    expect(stepAfter(1, 1, "next", WIDE)).toEqual({ view: 2, frontier: 2 });
    expect(stepAfter(2, 3, "next", WIDE)).toEqual({ view: 3, frontier: 3 });
    expect(stepAfter(3, 3, "back", WIDE)).toEqual({ view: 2, frontier: 3 });
    expect(stepAfter(1, 3, "back", WIDE)).toEqual({ view: 1, frontier: 3 });
    expect(stepAfter(WIDE.length - 1, WIDE.length - 1, "next", WIDE)).toBe("end");
    expect(stepAfter(2, 2, "close", WIDE)).toBe("end");
  });

  test("skipping a chapter lands on the first step of the next one", () => {
    expect(stepAfter(1, 1, "chapter", WIDE)).toEqual({ view: at("look"), frontier: at("look") });
    expect(stepAfter(at("go"), at("go"), "chapter", WIDE)).toEqual({ view: at("end"), frontier: at("end") });
    expect(stepAfter(at("end"), at("end"), "chapter", WIDE)).toBe("end");
  });

  test("the card's buttons", () => {
    expect(buttonsFor(0, 0, "waiting", WIDE)).toEqual(["not-now", "start"]);
    expect(buttonsFor(1, 1, "waiting", WIDE)).toEqual(["skip", "skip-chapter", "next"]);
    expect(buttonsFor(2, 2, "waiting", WIDE)).toEqual(["skip", "back", "next"]);
    // Looking back at a step already done: the chapter is skipped only from the step reached.
    expect(buttonsFor(1, 3, "done", WIDE)).toEqual(["skip", "next"]);
    // The last chapter has no chapter after it to skip to.
    expect(buttonsFor(at("go"), at("go"), "waiting", WIDE)).toEqual(["skip", "back", "next"]);
    expect(buttonsFor(at("end"), at("end"), "waiting", WIDE)).toEqual(["back", "finish"]);
    // A control that never comes: the tour can only close.
    expect(buttonsFor(at("pick"), at("pick"), "missing", WIDE)).toEqual(["close"]);
    expect(buttonsFor(at("look"), at("look"), "missing", WIDE)).toEqual(["skip", "back", "next"]);
  });

  test("a step that holds a list open can't be skipped past", () => {
    const steps: TourStep[] = [WIDE[0], { ...WIDE[at("list")], hold: true }, WIDE[at("look")]];
    expect(buttonsFor(1, 1, "waiting", steps)).toEqual(["skip", "next"]);
    expect(buttonsFor(1, 1, "waiting", [steps[0], { ...steps[1], hold: false }, steps[2]])).toEqual(["skip", "skip-chapter", "next"]);
  });
});

describe("only the outlined control takes input", () => {
  test("where a press landed", () => {
    expect(zoneOf({ card: true, target: true, except: false, moving: false })).toBe("card");
    expect(zoneOf({ card: false, target: true, except: false, moving: false })).toBe("target");
    expect(zoneOf({ card: false, target: true, except: true, moving: false })).toBe("page");
    expect(zoneOf({ card: false, target: true, except: false, moving: true })).toBe("page");
    expect(zoneOf({ card: false, target: false, except: false, moving: false })).toBe("page");
  });

  test("a press reaches the control only while its step waits, the card always, and the page never", () => {
    expect(allowsPointer("card", "finding")).toBe(true);
    expect(allowsPointer("target", "waiting")).toBe(true);
    expect(allowsPointer("target", "done")).toBe(false);
    expect(allowsPointer("target", "waiting", true)).toBe(false);
    for (const phase of ["finding", "waiting", "done", "missing"] as const) expect(allowsPointer("page", phase)).toBe(false);
  });

  test("Escape closes the tour and Tab is the tour's own, wherever the keyboard is", () => {
    for (const focus of ["text", "press", "button", "other"] as const) {
      expect(keyRule({ key: "Escape", mod: false, focus, canNext: false, canBack: false })).toEqual({ act: "close", toPage: false, prevent: true });
      expect(keyRule({ key: "Tab", mod: false, focus, canNext: false, canBack: false })).toEqual({ act: "tab", toPage: false, prevent: true });
    }
  });

  test("in the outlined field the visitor types freely, Enter does nothing, and paste still works", () => {
    expect(keyRule({ key: "a", mod: false, focus: "text", canNext: false, canBack: false })).toEqual({ act: null, toPage: true, prevent: false });
    expect(keyRule({ key: "Enter", mod: false, focus: "text", canNext: true, canBack: true })).toEqual({ act: null, toPage: false, prevent: true });
    expect(keyRule({ key: "v", mod: true, focus: "text", canNext: false, canBack: false })).toEqual({ act: null, toPage: true, prevent: false });
    expect(keyRule({ key: "k", mod: true, focus: "other", canNext: false, canBack: false })).toEqual({ act: null, toPage: false, prevent: false });
  });

  test("Enter and Space press the outlined control, and a card button presses itself", () => {
    for (const key of ["Enter", " "]) {
      expect(keyRule({ key, mod: false, focus: "press", canNext: false, canBack: false })).toEqual({ act: null, toPage: true, prevent: false });
      expect(keyRule({ key, mod: false, focus: "button", canNext: false, canBack: false })).toEqual({ act: null, toPage: false, prevent: false });
    }
  });

  test("the arrows and Enter move between steps where the step allows, and say why where it doesn't", () => {
    expect(keyRule({ key: "ArrowRight", mod: false, focus: "other", canNext: true, canBack: false }).act).toBe("next");
    expect(keyRule({ key: "Enter", mod: false, focus: "other", canNext: true, canBack: false }).act).toBe("next");
    expect(keyRule({ key: "ArrowRight", mod: false, focus: "other", canNext: false, canBack: false }).act).toBe("nudge");
    expect(keyRule({ key: "ArrowLeft", mod: false, focus: "other", canNext: false, canBack: true }).act).toBe("back");
    expect(keyRule({ key: "ArrowLeft", mod: false, focus: "other", canNext: false, canBack: false }).act).toBeNull();
    // A letter never reaches the page, and the keys that scroll are left to the browser.
    expect(keyRule({ key: "s", mod: false, focus: "other", canNext: true, canBack: true })).toEqual({ act: null, toPage: false, prevent: false });
    expect(keyRule({ key: "PageDown", mod: false, focus: "other", canNext: true, canBack: true }).prevent).toBe(false);
  });

  test("Tab goes round the places it may reach and nowhere else", () => {
    expect(tabNext(0, -1, false)).toBe(-1);
    expect(tabNext(3, -1, false)).toBe(0);
    expect(tabNext(3, -1, true)).toBe(2);
    expect(tabNext(3, 2, false)).toBe(0);
    expect(tabNext(3, 0, true)).toBe(2);
    expect(tabNext(3, 1, false)).toBe(2);
  });
});

describe("the words", () => {
  test("a laptop says click and a phone says tap", () => {
    expect(wordsFor("Tap the list, then tap Green.", true)).toBe("Click the list, then click Green.");
    expect(wordsFor("Tap the list.", false)).toBe("Tap the list.");
    expect(wordsFor("Tapestry", true)).toBe("Tapestry");
  });

  test("a line splits into words with each space a piece of its own", () => {
    expect(splitLine("Tap the list.")).toEqual(["Tap", " ", "the", " ", "list."]);
    expect(splitLine("One")).toEqual(["One"]);
  });

  test("leaving before doing anything goes back to the page the tour opened on", () => {
    expect(returnTo("/a?x=1", "/b")).toBe("/a?x=1");
    expect(returnTo("/a", "/a")).toBeNull();
    expect(returnTo("", "/a")).toBeNull();
  });
});

describe("where the card sits", () => {
  const laptop = { width: 1280, height: 800 };
  const phone = { width: 390, height: 844 };
  const card = { width: 360, height: 200 };
  const overlap = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  test("which way to scroll for something off the screen", () => {
    expect(offscreen({ x: 0, y: -80, width: 100, height: 40 }, laptop)).toBe("above");
    expect(offscreen({ x: 0, y: 900, width: 100, height: 40 }, laptop)).toBe("below");
    expect(offscreen({ x: 0, y: 300, width: 100, height: 40 }, laptop)).toBeNull();
    // Half hidden behind a bar at the top counts as above.
    expect(offscreen({ x: 0, y: 20, width: 100, height: 40 }, laptop, 64)).toBe("above");
    expect(offscreen({ x: 0, y: 50, width: 100, height: 40 }, laptop, 64)).toBeNull();
  });

  test("below its element when there's room, with a leader straight down", () => {
    const target = { x: 500, y: 100, width: 200, height: 40 };
    const p = placeCard(target, card, laptop);
    expect(p.side).toBe("below");
    expect(overlap(p.card, target)).toBe(false);
    expect(p.leader?.from.y).toBe(140);
    expect(p.leader?.to.y).toBe(p.card.y);
    expect(p.leader?.from.x).toBe(p.leader?.to.x);
  });

  test("above it when it sits low on the screen", () => {
    const target = { x: 500, y: 700, width: 200, height: 40 };
    const p = placeCard(target, card, laptop);
    expect(p.side).toBe("above");
    expect(overlap(p.card, target)).toBe(false);
  });

  test("in the middle of the screen when there's nothing to point at", () => {
    const p = placeCard(null, card, laptop);
    expect(p.side).toBe("center");
    expect(p.leader).toBeNull();
    expect(p.card.x).toBe((1280 - 360) / 2);
    expect(p.card.y).toBe(300);
  });

  test("clear of an open list while it points at one option in it, with no leader across the list", () => {
    const target = { x: 500, y: 120, width: 200, height: 40 };
    const list = { x: 480, y: 100, width: 260, height: 300 };
    const p = placeCard(target, card, laptop, list);
    expect(overlap(p.card, list)).toBe(false);
    expect(p.leader).toBeNull();
  });

  test("beside an element too tall for the card to go above or below", () => {
    const target = { x: 100, y: 40, width: 300, height: 720 };
    const p = placeCard(target, card, laptop);
    expect(p.side).toBe("right");
    expect(overlap(p.card, target)).toBe(false);
  });

  test("on a phone it spans the width, stays inside the screen, and docks for a tall or off screen element", () => {
    expect(phone.width).toBeLessThan(NARROW);
    const small = placeCard({ x: 20, y: 100, width: 100, height: 40 }, card, phone);
    expect(small.card.x).toBe(16);
    expect(small.card.width).toBe(390 - 32);
    const tall = placeCard({ x: 16, y: 80, width: 358, height: 700 }, card, phone);
    expect(tall.side).toMatch(/^dock-/);
    expect(tall.card.y + tall.card.height).toBeLessThanOrEqual(844 - 16);
    const off = placeCard({ x: 16, y: 1200, width: 358, height: 60 }, card, phone);
    expect(off.side).toBe("dock-bottom");
    expect(off.leader?.arrow).toBe(true);
    expect(off.leader!.to.y).toBeGreaterThan(off.card.y + off.card.height);
    const up = placeCard({ x: 16, y: -300, width: 358, height: 60 }, card, phone);
    expect(up.side).toBe("dock-top");
  });

  test("a card held after its step is done stays where it was and inside the screen", () => {
    const was = { x: 100, y: 500, width: 360, height: 200 };
    expect(heldCard(was, 200, laptop).card).toEqual(was);
    const taller = heldCard(was, 340, laptop);
    expect(taller.side).toBe("hold");
    expect(taller.card.y + 340).toBeLessThanOrEqual(800 - 16);
    expect(taller.leader).toBeNull();
  });

  test("the card is never taller than the screen less its margins", () => {
    expect(cardMax({ width: 390, height: 664 })).toBe(632);
    expect(cardMax({ width: 390, height: 20 })).toBe(0);
  });

  test("the arrow toward an off screen element is a line and a head at its tip", () => {
    expect(cueFor({ from: { x: 10, y: 10 }, to: { x: 10, y: 40 } })).toBe("M10 10L10 40M3 32L10 40L17 32");
    expect(cueFor({ from: { x: 10, y: 40 }, to: { x: 10, y: 8 } })).toBe("M10 40L10 8M3 16L10 8L17 16");
  });
});

describe("the motion", () => {
  test("the curve is cubic-bezier(0.22, 1, 0.36, 1): quick off the mark and a long settle", () => {
    expect(rigEase(0)).toBe(0);
    expect(rigEase(1)).toBe(1);
    expect(rigEase(-1)).toBe(0);
    expect(rigEase(2)).toBe(1);
    expect(rigEase(0.25)).toBeGreaterThan(0.7);
    let last = 0;
    for (let i = 1; i <= 100; i++) {
      const v = rigEase(i / 100);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  test("a rectangle part of the way from one to another", () => {
    const a = { x: 0, y: 0, width: 100, height: 40 };
    const b = { x: 200, y: 100, width: 300, height: 80 };
    expect(between(a, b, 0)).toEqual(a);
    expect(between(a, b, 1)).toEqual(b);
    expect(between(a, b, 0.5)).toEqual({ x: 100, y: 50, width: 200, height: 60 });
  });
});
