import { createApp, h } from "vue";
import AppTable from "../index.vue";

/** 用响应式宿主转发测试输入，验证父级动态更新监听器与数据源。 */
export function createTableTestApp(props: Record<string, unknown>) {
  return createApp({ render: () => h(AppTable, props) });
}
