import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here("../.."),
  resolve: {
    alias: [
      // The shared Browser helpers, pointed at the production build on port 3300.
      { find: /^\.\/config$/, replacement: here("./config.ts") },
      { find: /^@\//, replacement: here("../../src/") },
      { find: "server-only", replacement: here("../server-only.ts") },
    ],
  },
  test: { include: ["tests/security/**/*.test.ts"], fileParallelism: false, testTimeout: 60_000, hookTimeout: 60_000 },
});
