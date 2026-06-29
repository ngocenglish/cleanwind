import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  clean: true,
  noExternal: ["@cleanwind/core"],
  external: [
    "@babel/parser",
    "@babel/types",
    "commander",
    "fast-glob",
    "jiti",
    "magic-string",
    "prettier"
  ]
});
