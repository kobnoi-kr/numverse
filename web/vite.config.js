import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  base: "/app-dist/",
  build: {
    outDir: path.resolve(rootDir, "../public/app-dist"),
    emptyOutDir: true,
    sourcemap: false
  },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:3000", changeOrigin: true },
      "/ws": { target: "ws://localhost:3000", ws: true },
      "/images": { target: "http://localhost:3000" },
      "/css": { target: "http://localhost:3000" },
      "/js": { target: "http://localhost:3000" },
      "/uploads": { target: "http://localhost:3000" }
    }
  }
});
