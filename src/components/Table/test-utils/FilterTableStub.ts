import { defineComponent, h, type PropType } from "vue";
import type { DmTableRuntimeColumn } from "../types";

/** 挂载原生表格接收到的筛选弹层，供公共表格异步配置回归测试使用。 */
export default defineComponent({
  props: {
    columns: {
      type: Array as PropType<DmTableRuntimeColumn[]>,
      default: () => [],
    },
  },
  setup(props) {
    return () =>
      h(
        "section",
        props.columns.map((column) => {
          const render = column.filterDropdown;
          return typeof render === "function" ? render({}) : null;
        }),
      );
  },
});
