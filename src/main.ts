import { createApp, nextTick } from "vue";

import { createPinia } from "pinia";

import App from "@/App.vue";
import { registerGlobalComponents } from "@/components";
import { i18n } from "@/locales";
import { router } from "@/router";
import utils from "@/utils";

import "@/styles/index.less";

const app = createApp(App);

app.config.globalProperties.$utils = utils;

registerGlobalComponents(app);
app.use(createPinia());
app.use(router);
app.use(i18n);
app.mount("#app");

// 初次路由（含异步页面）渲染后交接给业务 loading，不等待业务接口完成。
void router.isReady().then(async () => {
  await nextTick();
  requestAnimationFrame(() => window.dispatchEvent(new Event("app:ready")));
});
