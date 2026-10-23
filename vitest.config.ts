import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src/", import.meta.url)).replace(/\\/g, "/");

export default defineConfig({
  // Only "@/..." — not scoped packages like "@prisma/...".
  resolve: { alias: [{ find: /^@\/(.*)$/, replacement: `${src}$1` }] },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
