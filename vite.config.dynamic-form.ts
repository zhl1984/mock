import { fileURLToPath, URL } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./dynamic-form", import.meta.url)),
  base: "/tool/dynamic-form/",
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 3300,
    strictPort: true,
  },
  build: {
    outDir: fileURLToPath(new URL("./dist/tool/dynamic-form", import.meta.url)),
    emptyOutDir: false,
    sourcemap: true,
  },
});
