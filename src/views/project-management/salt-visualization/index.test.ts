import { useMockFileStorage } from "@/test/mock-file-storage";
import { createApp, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import Page from "./index.vue";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  load: vi.fn(),
  route: { params: { id: "PJ202609230001" }, query: {} as { from?: string } },
}));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@/api/salt-visualization", () => ({
  getSaltVisualizationApi: mocks.load,
}));
vi.mock("./components/SaltVectorAtlas.vue", () => ({
  default: {
    props: ["projectName"],
    setup: (props: { projectName: string }) => () =>
      h("div", `项目向量画布·${props.projectName}`),
  },
}));
const disposers: Array<() => void> = [];
useMockFileStorage();

afterEach(() => {
  disposers.splice(0).forEach((fn) => fn());
  vi.clearAllMocks();
  mocks.route.params.id = "PJ202609230001";
  mocks.route.query = {};
  vi.unstubAllGlobals();
});

/** 隔离绘图，验证路由入口必须遵守项目开关与来源。 */
async function mountPage() {
  const container = document.createElement("div");
  const breadcrumb = vi.fn();
  const app = createApp(Page);
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  );
  app.use(i18n).use(Antd).provide(MAIN_LAYOUT_BREADCRUMB, breadcrumb);
  app.mount(container);
  disposers.push(() => app.unmount());
  await vi.waitFor(() =>
    expect(container.querySelector(".ant-spin")).toBeNull(),
  );
  await nextTick();
  return { container, breadcrumb };
}

describe("SALT 向量可视化页面", () => {
  it("关闭 SALT 的项目不加载向量，即使直接访问工作台", async () => {
    mocks.route.params.id = "PJ202609230002";
    const { container } = await mountPage();
    expect(mocks.load).not.toHaveBeenCalled();
    expect(container.textContent).toContain("当前项目未开启 SALT 自主学习");
  });

  it("加载项目级 Mock 数据并展示全屏向量画布", async () => {
    mocks.route.query = { from: "records" };
    mocks.load.mockResolvedValue({
      source: "demo",
      categories: [],
      points: [],
      rounds: [],
    });
    const { container } = await mountPage();
    expect(mocks.load).toHaveBeenCalledWith("PJ202609230001");
    expect(container.textContent).toContain("医学影像项目");
    expect(container.textContent).toContain("项目向量画布");
    expect(container.textContent).not.toContain("多轮样本选择与覆盖演进");
  });

  it("没有向量快照时展示空态，直接访问默认返回详情", async () => {
    mocks.load.mockResolvedValue(null);
    const { container } = await mountPage();
    expect(container.textContent).toContain("暂无向量快照");
    container.querySelector("button")?.click();
    expect(mocks.push).toHaveBeenCalledWith({
      name: "project-detail",
      params: { id: "PJ202609230001" },
    });
  });
});
