import { describe, expect, it } from "vitest";
import { TailwindCleaner, defaultConfig } from "../src/index.js";

describe("TailwindCleaner", () => {
  it("removes duplicate classes and sorts class attributes", () => {
    const source = 'export const Card = () => <div className="text-lg p-4 p-4 flex bg-red-500" />;';
    const result = TailwindCleaner.fix({
      filePath: "src/Card.tsx",
      source,
      config: defaultConfig
    });

    expect(result.output).toBe(
      'export const Card = () => <div className="flex p-4 text-lg bg-red-500" />;'
    );
  });

  it("reports conflicting utilities without removing them", () => {
    const source =
      'export const Card = () => <div className="p-2 p-4 text-sm text-lg hidden flex" />;';
    const result = TailwindCleaner.fix({
      filePath: "src/Card.tsx",
      source,
      config: defaultConfig
    });

    expect(result.output).toContain("flex hidden p-2 p-4 text-lg text-sm");
    expect(result.conflicts).toEqual([
      expect.objectContaining({ conflictingClasses: ["p-2", "p-4"] }),
      expect.objectContaining({ conflictingClasses: ["text-sm", "text-lg"] }),
      expect.objectContaining({ conflictingClasses: ["hidden", "flex"] })
    ]);
  });
});
