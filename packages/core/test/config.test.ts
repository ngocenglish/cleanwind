import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/index.js";

let cwd: string;

describe("loadConfig", () => {
  beforeEach(async () => {
    cwd = await fs.mkdtemp(path.join(os.tmpdir(), "cleanwind-config-"));
  });

  afterEach(async () => {
    await fs.rm(cwd, { recursive: true, force: true });
  });

  it("loads cleanwind.config.ts and merges defaults", async () => {
    await fs.writeFile(
      path.join(cwd, "cleanwind.config.ts"),
      "export default { imports: false, include: ['app/**/*.tsx'] };"
    );

    await expect(loadConfig(cwd)).resolves.toMatchObject({
      imports: false,
      tailwind: true,
      include: ["app/**/*.tsx"]
    });
  });
});
