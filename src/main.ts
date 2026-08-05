import { createApp } from "vue";

import { createPinia } from "pinia";

import App from "@/App.vue";
import { i18n } from "@/locales";
import { router } from "@/router";
import utils from "@/utils";

import "@/styles/index.less";

const app = createApp(App);

app.config.globalProperties.$utils = utils;

app.use(createPinia());
app.use(router);
app.use(i18n);
app.mount("#app");
