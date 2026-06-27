import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { check, fix } from "../src/index.js";

let cwd: string;

describe("runner", () => {
  beforeEach(async () => {
    cwd = await fs.mkdtemp(path.join(os.tmpdir(), "cleanwind-"));
    await fs.mkdir(path.join(cwd, "src"), { recursive: true });
    await fs.writeFile(
      path.join(cwd, "cleanwind.config.ts"),
      [
        "export default {",
        "  include: ['src/**/*.{ts,tsx}'],",
        "  exclude: ['dist'],",
        "  detectConflicts: false",
        "};"
      ].join("\n")
    );
  });

  afterEach(async () => {
    await fs.rm(cwd, { recursive: true, force: true });
  });

  it("checks and fixes project files", async () => {
    const file = path.join(cwd, "src", "App.tsx");
    await fs.writeFile(
      file,
      'import unused from "pkg";\n\nexport const App = () => <div className="p-4 p-4" />;\n'
    );

    const checkResult = await check({ cwd });
    expect(checkResult.ok).toBe(false);
    expect(checkResult.changedFiles).toEqual([file]);

    const fixResult = await fix({ cwd });
    expect(fixResult.writtenFiles).toEqual([file]);
    await expect(fs.readFile(file, "utf8")).resolves.toBe(
      'export const App = () => <div className="p-4" />;\n'
    );
  });
});
