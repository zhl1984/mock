import { createI18n } from "vue-i18n";

import zhCN from "@/locales/messages/zh-CN";

const messages = {
  "zh-CN": zhCN,
};

export type AppLocale = keyof typeof messages;

/** 判断传入语言是否已在当前应用的语言包注册表中声明。 */
function isAppLocale(value: string): value is AppLocale {
  return Object.prototype.hasOwnProperty.call(messages, value);
}

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: "zh-CN",
  fallbackLocale: "zh-CN",
  messages,
});

/** 设置运行时语言；不写入任何持久化介质，非法值回退到简体中文。 */
export function setLocale(value?: string): AppLocale {
  const locale = value && isAppLocale(value) ? value : "zh-CN";
  i18n.global.locale.value = locale;
  return locale;
}
