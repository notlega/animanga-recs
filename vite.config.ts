import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function src(dir: string): string {
  return fileURLToPath(new URL(`./src/${dir}`, import.meta.url));
}

function root(dir: string): string {
  return fileURLToPath(new URL(`./${dir}`, import.meta.url));
}

const rpcProxy = {
  // hono api lives on the second dev process
  "/rpc": "http://localhost:5174",
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist/web" },
  resolve: {
    alias: {
      "@/components": src("components"),
      "@/lib": src("lib"),
      "@/routes": src("routes"),
      "@/styles": src("styles"),
      "@/crawl": root("crawl"),
      "@/db": root("db"),
      "@/library": root("library"),
      "@/libs": root("libs"),
      "@/recs": root("recs"),
      "@/scripts": root("scripts"),
      "@/server": root("server"),
    },
  },
  server: {
    proxy: rpcProxy,
  },
  preview: {
    proxy: rpcProxy,
  },
});
