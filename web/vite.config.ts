import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here("."),
  plugins: [tailwindcss(), svelte()],
  resolve: {
    alias: { "@shared": here("../shared") },
  },
  build: {
    outDir: here("../dist/web"),
    emptyOutDir: true,
    target: "safari16",
  },
  server: {
    host: true,
    proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" },
    fs: { allow: [here("..")] },
  },
});
