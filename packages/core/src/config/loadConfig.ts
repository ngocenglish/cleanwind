import { existsSync } from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";
import { defaultConfig, type CleanwindConfig } from "../types.js";

type UserConfig = Partial<CleanwindConfig>;

const configFiles = [
  "cleanwind.config.ts",
  "cleanwind.config.mts",
  "cleanwind.config.js",
  "cleanwind.config.mjs"
];

/** Loads and merges a cleanwind config file from the provided working directory. */
export async function loadConfig(cwd: string, configPath?: string): Promise<CleanwindConfig> {
  const resolvedPath = configPath ? path.resolve(cwd, configPath) : findConfig(cwd);

  if (!resolvedPath) {
    return defaultConfig;
  }

  const jiti = createJiti(import.meta.url, { moduleCache: false });
  const loaded = await jiti.import<UserConfig>(resolvedPath, { default: true });

  return {
    ...defaultConfig,
    ...loaded,
    include: loaded.include ?? defaultConfig.include,
    exclude: loaded.exclude ?? defaultConfig.exclude
  };
}

function findConfig(cwd: string): string | undefined {
  for (const file of configFiles) {
    const candidate = path.join(cwd, file);
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return undefined;
}
