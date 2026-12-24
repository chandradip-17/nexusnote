import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": at("./src"), "server-only": at("./tests/helpers/empty.ts") } },
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 20_000, hookTimeout: 60_000 },
});
