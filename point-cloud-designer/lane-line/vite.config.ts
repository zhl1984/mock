import { resolve } from "path";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

const base = "/lane-line-designer/";

export default defineConfig({
  root: __dirname,
  base,
  publicDir: resolve(__dirname, "../../public/lane-line-designer"),
  plugins: [vue()],
  resolve: {
    alias: {
      "pc-editor": resolve(__dirname, "src/packages/pc-editor"),
      "pc-render": resolve(__dirname, "src/packages/pc-render"),
    },
  },
  build: {
    outDir: resolve(__dirname, "dist"),
  },
});
