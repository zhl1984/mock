import { createApp, defineComponent, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it } from "vitest";

import { i18n } from "@/locales";
import ColumnManager from "./ColumnManager.vue";
import type { DmTableRuntimeColumn } from "./types";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("ColumnManager", () => {
  it("调用方切换列结构后同步输出新列", async () => {
    const columns = ref<DmTableRuntimeColumn[]>([
      { key: "member", dataIndex: "member", titleDisplay: "成员" },
      { key: "annotation", dataIndex: "annotation", titleDisplay: "标注" },
    ]);
    const changedColumns: string[][] = [];
    const host = defineComponent({
      setup: () => () =>
        h(ColumnManager, {
          columns: columns.value,
          config: true,
          onChange: (value: DmTableRuntimeColumn[]) => {
            changedColumns.push(value.map((column) => String(column.key)));
          },
        }),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(host);
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());

    expect(changedColumns.at(-1)).toEqual(["member", "annotation"]);

    columns.value = [
      { key: "member", dataIndex: "member", titleDisplay: "成员" },
      { key: "quality", dataIndex: "quality", titleDisplay: "质检" },
      { key: "accuracy", dataIndex: "accuracy", titleDisplay: "准确率" },
    ];
    await nextTick();

    expect(changedColumns.at(-1)).toEqual(["member", "quality", "accuracy"]);
  });
});
