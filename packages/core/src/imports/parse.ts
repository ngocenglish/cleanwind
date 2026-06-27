import { parse, type ParserPlugin } from "@babel/parser";
import type { File } from "@babel/types";

const plugins: ParserPlugin[] = [
  "jsx",
  "typescript",
  "decorators-legacy",
  "classProperties",
  "classPrivateProperties",
  "classPrivateMethods",
  "dynamicImport",
  "importAttributes"
];

export function parseSource(source: string): File {
  return parse(source, {
    sourceType: "module",
    plugins,
    errorRecovery: true,
    tokens: true
  });
}
