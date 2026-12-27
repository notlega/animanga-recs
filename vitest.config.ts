import { defineConfig } from "vitest/config";

export default defineConfig({
  // node-only pipeline + server code: crawlers, taxonomy, build-db, rec engine.
  // browser-bound component tests, if they ever appear, should get their
  // own project entry with environment "jsdom" instead of flipping this one.
  test: {
    environment: "node",
    include: ["__tests__/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/dist-server/**"],
    // tests import describe/it/expect explicitly - keeps biome's
    // noUndeclaredGlobals happy and grep-friendly
    globals: false,
  },
  resolve: {
    alias: [
      {
        find: "@/",
        replacement: new URL("./", import.meta.url).pathname,
      },
    ],
  },
});
