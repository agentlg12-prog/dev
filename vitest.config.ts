import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  // Anchor the root to this directory. Without it, vitest can walk up and pick a
  // stray config in a parent folder, resolving setupFiles/include one level too
  // high (e.g. ../src/test/setup.ts -> "Cannot find module").
  root: __dirname,
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: [path.resolve(__dirname, "src/test/setup.ts")],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
