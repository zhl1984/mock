import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// 单独入口和依赖，避免验证组件影响主应用的构建与业务路由。
export default defineConfig({ plugins: [vue()] });
