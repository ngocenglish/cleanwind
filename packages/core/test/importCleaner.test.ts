import { describe, expect, it } from "vitest";
import { ImportCleaner, defaultConfig } from "../src/index.js";

describe("ImportCleaner", () => {
  it("removes unused imports, merges duplicates, sorts specifiers, and groups imports", () => {
    const source = [
      'import Button from "@/components/Button";',
      'import React from "react";',
      'import { useMemo, useState } from "react";',
      'import unused from "zod";',
      'import clsx from "clsx";',
      'import "./style.css";',
      "",
      "export function App() {",
      "  const [count] = useState(0);",
      '  return <Button className={clsx("p-4")}>{count}{React.version}</Button>;',
      "}"
    ].join("\n");

    const result = ImportCleaner.fix({
      filePath: "src/App.tsx",
      source,
      config: defaultConfig
    });

    expect(result.output).toBe(
      [
        'import clsx from "clsx";',
        'import React, { useState } from "react";',
        "",
        'import Button from "@/components/Button";',
        "",
        'import "./style.css";',
        "",
        "export function App() {",
        "  const [count] = useState(0);",
        '  return <Button className={clsx("p-4")}>{count}{React.version}</Button>;',
        "}"
      ].join("\n")
    );
  });

  it("keeps side-effect imports even when no identifiers are referenced", () => {
    const result = ImportCleaner.fix({
      filePath: "src/main.ts",
      source: ['import "./reset.css";', 'import unused from "pkg";', "", "console.log(1);"].join(
        "\n"
      ),
      config: defaultConfig
    });

    expect(result.output).toBe(['import "./reset.css";', "", "console.log(1);"].join("\n"));
  });
});
