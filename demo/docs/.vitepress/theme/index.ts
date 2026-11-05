import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";
import Antd from "ant-design-vue";
import Layout from "./Layout.vue";
import "./custom.css";

export default {
  extends: DefaultTheme,
  Layout,
  // 只注册组件，不引入全局 reset，避免覆盖 VitePress 默认文档样式。
  enhanceApp({ app }) {
    app.use(Antd);
  },
} satisfies Theme;
