import { createApp, defineComponent, h, nextTick } from "vue";
import { Input } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";
import ReviewRecordsPage from "./index.vue";

const routeState = {
  fullPath:
    "/task-management/PJ202609220001/tasks/project-task-1/review-records",
  name: "project-task-review-records",
  params: { projectId: "PJ202609220001", taskId: "project-task-1" },
};
const breadcrumb = vi.fn();

vi.mock("vue-router", () => ({
  useRoute: () => routeState,
}));
vi.mock("@/components/Table/index.vue", () => ({
  default: defineComponent({
    props: {
      tableTitle: { type: String, default: "" },
      columns: { type: Array, default: () => [] },
      dataSource: { type: Array, default: () => [] },
    },
    setup(props, { slots }) {
      return () =>
        h("div", { class: "review-record-table" }, [
          h("h2", props.tableTitle),
          slots.titleTool?.(),
          (props.columns as Array<{ title: string }>).map((column) =>
            h("span", column.title),
          ),
          (props.dataSource as Array<{ sampleName: string }>).map((row) =>
            h("div", row.sampleName),
          ),
        ]);
    },
  }),
}));

afterEach(() => {
  breadcrumb.mockReset();
  document.body.innerHTML = "";
});

describe("review records page", () => {
  it("renders a list page with issue records and four-level breadcrumb", async () => {
    const container = document.createElement("div");
    const app = createApp(ReviewRecordsPage);
    app.component("AInput", Input);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, breadcrumb);
    app.mount(container);
    await nextTick();

    expect(container.textContent).toContain("审核记录");
    expect(container.textContent).toContain("审核人");
    expect(container.textContent).not.toContain("质检人");
    expect(container.textContent).toContain("样本3");
    expect(container.textContent).toContain("样本4");
    expect(container.querySelector(".ant-drawer")).toBeNull();
    const resolveBreadcrumb = breadcrumb.mock
      .calls[0]?.[0] as () => Array<unknown>;
    expect(resolveBreadcrumb()).toHaveLength(4);
    app.unmount();
  });

  it("filters issue records by sample name and replaces the record count", async () => {
    const container = document.createElement("div");
    const app = createApp(ReviewRecordsPage);
    app.component("AInput", Input);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, breadcrumb);
    app.mount(container);
    await nextTick();

    expect(container.textContent).not.toContain("2 条记录");
    const searchInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="请输入样本名称"]',
    );
    expect(searchInput).not.toBeNull();
    searchInput!.value = "样本4";
    searchInput!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    expect(container.textContent).not.toContain("样本3");
    expect(container.textContent).toContain("样本4");
    app.unmount();
  });

  it("shows an empty list for a task without review records", async () => {
    routeState.params.taskId = "project-task-no-record";
    const container = document.createElement("div");
    const app = createApp(ReviewRecordsPage);
    app.component("AInput", Input);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, breadcrumb);
    app.mount(container);
    await nextTick();

    expect(container.textContent).not.toContain("样本3");
    app.unmount();
    routeState.params.taskId = "project-task-1";
  });
});
