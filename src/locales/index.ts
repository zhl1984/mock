import { createI18n } from "vue-i18n";

import enUS from "@/locales/messages/en-US";
import zhCN from "@/locales/messages/zh-CN";

export type AppLocale = "zh-CN" | "en-US";

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: "zh-CN",
  fallbackLocale: "zh-CN",
  messages: {
    "zh-CN": zhCN,
    "en-US": enUS,
  },
});
