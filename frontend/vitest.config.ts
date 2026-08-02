import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Mirrors the `@/*` path alias from tsconfig.json; Vitest does not read it.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // Only the pure feature logic is covered here. Components are left to
    // typechecking and `next build`, which is where their failures show up.
    include: ["src/lib/**/*.test.ts"],
  },
});
