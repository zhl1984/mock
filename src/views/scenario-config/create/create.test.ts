import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ScenarioCreate from "./index.vue";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  refresh: vi.fn(),
  push: vi.fn(),
}));
vi.mock("@/api/scenario", () => ({
  createScenarioApi: mocks.create,
}));
vi.mock("@/stores/scenario", () => ({
  useScenarioStore: () => ({ refresh: mocks.refresh }),
}));
vi.mock("vue-router", () => ({
  useRouter: () => ({ push: mocks.push }),
  useRoute: () => ({ fullPath: "/scenario-config/create" }),
}));
let cleanup = () => undefined as void;
/** 挂载真实表单，通过输入和提交验证防重复创建行为。 */
function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(ScenarioCreate);
  app.use(i18n);
  app.mount(host);
  cleanup = () => {
    app.unmount();
    host.remove();
  };
  return host;
}
/** 用户填写名称后触发表单提交，不依赖组件私有方法。 */
async function submit(host: HTMLElement, name: string) {
  const input = host.querySelector("input")!;
  input.value = name;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  host
    .querySelector("form")!
    .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.refresh.mockResolvedValue(undefined);
  mocks.push.mockResolvedValue(undefined);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("新增场景", () => {
  it("空白名称拒绝创建", async () => {
    const host = mount();
    await submit(host, "  ");
    await vi.waitFor(() =>
      expect(host.textContent).toContain(
        i18n.global.t("scenarioConfig.form.nameRequired"),
      ),
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("请求未完成时重复提交只创建一次", async () => {
    let resolve!: (value: unknown) => void;
    mocks.create.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const host = mount();
    await submit(host, "场景");
    await vi.waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    await submit(host, "场景");
    await nextTick();
    expect(mocks.create).toHaveBeenCalledTimes(1);
    resolve({ id: 1 });
    await vi.waitFor(() => expect(mocks.push).toHaveBeenCalled());
  });
  it("创建成功但刷新失败仍返回列表且不会重复创建", async () => {
    mocks.create.mockResolvedValue({ id: 1 });
    mocks.refresh.mockRejectedValue(new Error("offline"));
    const host = mount();
    await submit(host, "场景");
    await vi.waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith({ name: "scenario-config" }),
    );
    await submit(host, "场景");
    await nextTick();
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
});
