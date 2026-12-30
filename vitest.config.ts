import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@lifegame/content/browser": path.resolve(__dirname, "packages/content/src/browser.ts"),
      "@lifegame/schema": path.resolve(__dirname, "packages/schema/src"),
      "@lifegame/engine": path.resolve(__dirname, "packages/engine/src"),
      "@lifegame/content": path.resolve(__dirname, "packages/content/src"),
    },
  },
  test: {
    include: ["packages/**/*.test.ts", "tools/**/*.test.ts", "apps/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**"],
    environment: "node",
  },
});
