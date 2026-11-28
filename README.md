# SIFT tour

SIFT, the Survey of Industrial Farming and Testing, is a search tool for patents, tech papers, welfare studies, and news articles on farm animal technology. It lives at https://sift.watch

This package is the engine behind the tour a visitor takes the first time they open SIFT. The tour teaches the whole tool one step at a time, and the visitor does every step with their own hands.

Built by Aunum, Full Stack Developer and Designer with over 20 years of experience.

Founder and Developer, SIFT, Independent project, 2026

https://github.com/aunumever

## What the tour promises

1. One step at a time. Each step names one action in plain words.
2. The visitor does the step. The tour never types, clicks, scrolls, or opens a menu for them.
3. A wrong entry never moves the tour on. The card says kindly what to do instead.
4. Only the outlined control takes input. The rest of the page stays readable and takes no press.
5. Once a step is done, one line says why it matters.
6. Everything works with a keyboard alone, and Escape always closes the tour.

## What is in the package

Plain TypeScript with no framework and no page. Your own overlay draws the card and the outline, then asks these rules what to do.

| Part | What it answers |
|---|---|
| `stepsFor`, `autoNext`, `chapterAt` | Which steps a wide or a small screen gets, and which chapter and step the card shows |
| `typedState`, `stepDone` | Whether the visitor has done exactly what the step asks |
| `canNext`, `stepAfter`, `buttonsFor` | When Next opens, where Next and Back and a skipped chapter lead, and which buttons the card shows |
| `zoneOf`, `allowsPointer`, `keyRule`, `tabNext` | What a press and a key may do while the tour is open |
| `offscreen`, `placeCard`, `heldCard`, `cardMax`, `cueFor` | Where the card sits so it never covers what it points at, on a laptop and on a phone |
| `rigEase`, `between` | The motion curve and a rectangle part of the way between two others |
| `wordsFor`, `splitLine`, `returnTo` | Click or tap wording, a line split into words, and the way back for a visitor who leaves at once |

## Use it

```sh
bun add github:aunumever/sift-tour
```

```ts
import { buttonsFor, canNext, stepDone, type TourStep } from "sift-tour";

const steps: TourStep[] = [
  { id: "welcome", target: null, do: "Welcome. You do each step yourself." },
  { id: "type", chapter: "find", target: "#search", kind: "text", do: "Type red apples in the search box.", expect: { kind: "typed", text: "red apples" }, why: "Plain words find things." },
];

const seen = { path: "/", search: "", typed: "red apples", has: () => false };
const done = stepDone(steps[1], seen);
canNext(1, 1, done ? "done" : "waiting", steps);
buttonsFor(1, 1, "waiting", steps);
```

## Test it

```sh
bun install
bun run verify
```

## Licence

MIT. See the LICENSE file.
