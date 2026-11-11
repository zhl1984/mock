import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";
import Antd from "ant-design-vue";
import { createI18n } from "vue-i18n";
import Layout from "./Layout.vue";
import "./custom.css";

/** DmCharts 的空状态会调用 useI18n，文档站只提供这一条文案。 */
const i18n = createI18n({
  legacy: false,
  locale: "zh-CN",
  fallbackLocale: "zh-CN",
  messages: {
    "zh-CN": {
      components: {
        charts: {
          empty: "暂无数据",
        },
      },
    },
  },
});

export default {
  extends: DefaultTheme,
  Layout,
  // 只注册组件，不引入全局 reset，避免覆盖 VitePress 默认文档样式。
  enhanceApp({ app }) {
    app.use(Antd);
    app.use(i18n);
  },
} satisfies Theme;
