import { fileURLToPath, URL } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import Components from "unplugin-vue-components/vite";
import { AntDesignVueResolver } from "unplugin-vue-components/resolvers";

export default defineConfig({
  root: fileURLToPath(new URL("./quality-comment", import.meta.url)),
  base: "/tool/quality-comment/",
  plugins: [
    vue(),
    Components({
      dts: "src/types/components.d.ts",
      resolvers: [AntDesignVueResolver({ importStyle: false })],
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 3000,
    strictPort: true,
  },
  build: {
    outDir: fileURLToPath(
      new URL("./dist/tool/quality-comment", import.meta.url),
    ),
    emptyOutDir: false,
    sourcemap: true,
  },
});
