import { createApp } from "vue";

import { createPinia } from "pinia";

import App from "@/App.vue";
import { i18n } from "@/locales";
import { router } from "@/router";
import "@/styles/theme.css";
import "@/styles/index.css";
import "@/styles/utilities.less";
import "@/styles/ant-design/index.less";
import utils from "@/utils";

const app = createApp(App);

app.config.globalProperties.$utils = utils;

app.use(createPinia());
app.use(router);
app.use(i18n);
app.mount("#app");
