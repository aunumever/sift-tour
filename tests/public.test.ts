// What this repo publishes. The licence and the README sign one name, and files that only guide local tooling stay
// out of git.
import { describe, expect, test } from "bun:test";

const root = new URL("..", import.meta.url).pathname;
const read = (file: string) => Bun.file(root + file).text();

const git = (...args: string[]) => {
  const run = Bun.spawnSync(["git", ...args], { cwd: root });
  if (run.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${run.stderr.toString()}`);
  return run.stdout.toString().split("\n").filter(Boolean);
};

const LOCAL = ["AGENTS.md", "CLAUDE.md", ".claude/"];

describe("the name on the work", () => {
  test("the licence and the README sign as Aunum", async () => {
    expect(await read("LICENSE")).toMatch(/^Copyright \(c\) 2026 Aunum$/m);
    expect(await read("README.md")).toMatch(/^Built by Aunum, /m);
  });
});

describe("local files stay local", () => {
  test("none of them is tracked", () => {
    const tracked = git("ls-files");
    expect(tracked).toContain("package.json");
    expect(tracked.filter((file) => /(^|\/)(AGENTS\.md|CLAUDE(\.local)?\.md|\.claude\/)/.test(file))).toEqual([]);
  });

  test("each of them is ignored", async () => {
    const ignored = (await read(".gitignore")).split("\n");
    for (const entry of LOCAL) expect(ignored).toContain(entry);
  });
});
