import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests resolve "@/..." imports the way the app does (see tsconfig.json).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
