import { createApp } from "vue";
import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import Demo from "./views/timeline-demo/index.vue";
import { messages } from "./messages";
import "vue-clip-track/style.css";
import "../../../src/styles/components/display.less";
import "../../../src/styles/components/spacing.less";

// 独立 Pinia 隔离库中 playback、tracks 等通用 store 名称。
createApp(Demo)
  .use(createPinia())
  .use(createI18n({ legacy: false, locale: "zh-CN", messages }))
  .mount("#app");
