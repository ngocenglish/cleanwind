# cleanwind

[![license](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-first-3178c6.svg)](https://www.typescriptlang.org/)

Clean up messy imports and Tailwind CSS classes before they hit your PR.

`cleanwind` is a TypeScript-first CLI and core library that removes duplicate
imports, organizes import groups, deduplicates Tailwind CSS classes, sorts
utilities, and reports class conflicts in JavaScript and TypeScript projects.

Use it as a fast local cleanup command, a staged-file pre-commit check, or the
engine behind editor and workflow integrations.

## Why cleanwind?

- Clean imports and Tailwind classes with one tool.
- Remove duplicate import specifiers and duplicate utility classes.
- Merge imports from the same module and keep side-effect imports safe.
- Sort package, alias, and relative imports into stable groups.
- Sort Tailwind CSS utilities into a predictable order.
- Detect conflicting utilities like `p-2 p-4` without guessing which one to keep.
- Reuse the same engine from the CLI, the core workspace package, or the VS Code package.

## Installation

Install from npm:

```sh
pnpm add -D cleanwind
```

You can also use npm, yarn, or bun:

```sh
npm install -D cleanwind
yarn add -D cleanwind
bun add -d cleanwind
```

## Quick Start

```sh
pnpm cleanwind check
pnpm cleanwind fix
pnpm cleanwind fix --staged
```

`check` reports cleanup opportunities. `fix` writes changes. `fix --staged`
limits cleanup to staged Git files, which makes it useful before commits.

## What It Fixes

### Imports

`cleanwind` removes unused import specifiers, merges duplicated imports from the
same module, sorts specifiers, and groups import sources in this order:

1. packages
2. `@/` aliases
3. relative imports

Side-effect imports are preserved.

```ts
import "./globals.css";
import { Button } from "@/components/button";
import React, { useMemo } from "react";
import { cn } from "@/lib/cn";
import { useState } from "react";
```

becomes:

```ts
import React, { useMemo, useState } from "react";

import { Button } from "@/components/button";
import { cn } from "@/lib/cn";

import "./globals.css";
```

### Tailwind CSS Classes

`cleanwind` removes duplicated classes and sorts utility classes in a stable
Tailwind-style order.

```tsx
<div className="text-lg p-4 p-4 flex bg-red-500" />
```

becomes:

```tsx
<div className="flex p-4 text-lg bg-red-500" />
```

### Conflict Detection

Conflicting utilities are reported but not automatically fixed:

- `p-2 p-4`
- `text-sm text-lg`
- `bg-red-500 bg-blue-500`
- `flex block`
- `hidden flex`

The core API returns conflicts as structured data:

```ts
interface Conflict {
  file: string;
  line: number;
  conflictingClasses: string[];
  suggestion: string;
}
```

## CLI

```sh
cleanwind check
cleanwind check --cwd ./apps/web
cleanwind check --config ./cleanwind.config.ts
cleanwind check --write
cleanwind check --verbose

cleanwind fix
cleanwind fix --staged
cleanwind fix --check
cleanwind fix --cwd ./apps/web --verbose
```

Options:

- `--cwd <path>` changes the working directory.
- `--config <path>` loads a specific config file.
- `--write` writes fixes when used with `check`.
- `--check` previews fixes when used with `fix`.
- `--verbose` prints detailed diagnostics.
- `--staged` limits `fix` to staged Git files.

## Configuration

Create `cleanwind.config.ts`:

```ts
export default {
  imports: true,
  tailwind: true,
  removeDuplicateImports: true,
  removeDuplicateClasses: true,
  sortImports: true,
  sortTailwindClasses: true,
  detectConflicts: true,
  include: ["src/**/*.{js,jsx,ts,tsx}"],
  exclude: ["node_modules", ".next", "dist"]
};
```

## Core API

The reusable engine lives in `packages/core`. The published CLI bundles this
engine so `cleanwind` can be installed without a separate core package.

```ts
import { ImportCleaner, TailwindCleaner, check, fix } from "@cleanwind/core";

const importResult = ImportCleaner.check({
  filePath: "src/App.tsx",
  source,
  config
});

const tailwindResult = TailwindCleaner.fix({
  filePath: "src/App.tsx",
  source,
  config
});

const projectCheck = await check({ cwd: process.cwd() });
const projectFix = await fix({ cwd: process.cwd(), write: true });
```

Every cleaner exposes `check()` and `fix()`. Project-level orchestration is
available through `check()` and `fix()`.

## VS Code

This repository includes a VS Code extension package in `packages/vscode`. It
uses `@cleanwind/core` and contributes commands for checking or fixing the
current file and workspace.

## Status

`cleanwind` is currently `0.1.x`. It is suitable for early adoption, local
cleanup workflows, and integration experiments. Review generated diffs before
committing changes, especially when introducing it to a large existing codebase.

## Roadmap

- publish the VS Code extension
- richer Tailwind config awareness
- framework-specific class extraction
- SARIF and JSON output modes
- cache-aware project scanning

## Development

```sh
pnpm install
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```
