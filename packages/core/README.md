# @cleanwind/core

Core import and Tailwind CSS class cleaning APIs for `cleanwind`.

Use this package when you want to run cleanwind from your own tooling, editor
extension, build workflow, or script.

## Installation

```sh
pnpm add -D @cleanwind/core
```

## Usage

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
