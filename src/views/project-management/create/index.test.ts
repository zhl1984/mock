import { createApp, h, nextTick, onMounted, type SetupContext } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ProjectCreate from "./index.vue";

const state = vi.hoisted(() => ({
  create: vi.fn(),
  push: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
  validate: vi.fn(),
  section: {
    name: "ProjectSectionStub",
    props: ["modelValue", "section", "ownerUserId"],
    emits: ["update:modelValue", "update:ownerUserId"],
    setup(
      props: { modelValue: Record<string, unknown> },
      { expose, emit }: SetupContext,
    ) {
      expose({
        validate: () => state.validate(),
        getForm: () => props.modelValue,
      });
      // 子控件通过真实 v-model 协议提供草稿，验证父页收到最新字段。
      onMounted(() => {
        const value = props.modelValue;
        if ("projectName" in value)
          emit("update:modelValue", {
            projectName: "测试项目",
            projectDesc: "",
            ownerUserId: undefined,
            deadline: "2099-01-01",
          });
        else if ("sceneId" in value)
          emit("update:modelValue", { sceneId: 2, annotationTypeId: 1 });
        else if ("annotatorUserIds" in value) {
          emit("update:modelValue", {
            annotatorUserIds: [3],
            qualityUserIds: { "1": [4] },
          });
          emit("update:ownerUserId", 9);
        } else
          emit("update:modelValue", {
            datasetId: 5,
            dataType: "IMAGE",
            batchSize: 10,
            iterationEnabled: false,
            iterationConfig: {},
          });
      });
      return () => h("div");
    },
  },
}));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("@/api/project", () => ({ createProjectApi: state.create }));
vi.mock("ant-design-vue", () => ({
  message: { error: state.error, success: state.success },
}));
vi.mock("../components/ProjectBasicInfoStep.vue", () => ({
  default: state.section,
}));
vi.mock("../components/ProjectSceneStep.vue", () => ({
  default: state.section,
}));
vi.mock("../components/ProjectMemberStep.vue", () => ({
  default: state.section,
}));
vi.mock("../components/ProjectDataSourceStep.vue", () => ({
  default: state.section,
}));

const cleanups: Array<() => void> = [];
/** 挂载页面；子分区只替换数据依赖，保留父页确认和取消的真实事件。 */
async function mountPage() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const app = createApp(ProjectCreate);
  app.use(i18n);
  app.provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  await nextTick();
  const buttons = host.querySelectorAll<HTMLButtonElement>("button");
  return { confirm: buttons[1], cancel: buttons[0] };
}

beforeEach(() => {
  vi.clearAllMocks();
  state.validate.mockReset().mockResolvedValue(undefined);
  state.create.mockReset().mockResolvedValue(true);
});
afterEach(() => cleanups.splice(0).forEach((dispose) => dispose()));

describe("新建项目确认流程", () => {
  it("取消不发送创建请求", async () => {
    const { cancel } = await mountPage();
    cancel.click();
    expect(state.create).not.toHaveBeenCalled();
    expect(state.push).toHaveBeenCalledWith({ name: "project-management" });
  });

  it("校验失败不请求也不导航", async () => {
    state.validate.mockRejectedValueOnce(new Error("required"));
    const { confirm } = await mountPage();
    document
      .querySelectorAll<HTMLElement>("[data-section]")
      .forEach((section) => {
        section.scrollIntoView = vi.fn();
      });
    confirm.click();
    await vi.waitFor(() => expect(state.validate).toHaveBeenCalled());
    await nextTick();
    expect(state.create).not.toHaveBeenCalled();
    expect(state.push).not.toHaveBeenCalled();
  });

  it("连续确认仅发送一次，提交期间取消无效", async () => {
    let resolveSave: (value: boolean) => void = () => undefined;
    state.create.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const { confirm, cancel } = await mountPage();
    confirm.click();
    confirm.click();
    await vi.waitFor(() => expect(state.create).toHaveBeenCalledTimes(1));
    cancel.click();
    expect(state.push).not.toHaveBeenCalled();
    expect(state.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerUserId: 9,
        annotatorUserIds: [3],
        sceneId: 2,
      }),
    );
    resolveSave(true);
    await vi.waitFor(() =>
      expect(state.push).toHaveBeenCalledWith({ name: "project-management" }),
    );
  });

  it.each([false, null])("接口返回 %s 保留页面且可重试", async (result) => {
    state.create.mockResolvedValueOnce(result);
    const { confirm } = await mountPage();
    confirm.click();
    await vi.waitFor(() => expect(state.error).toHaveBeenCalled());
    expect(state.push).not.toHaveBeenCalled();
    expect(state.success).not.toHaveBeenCalled();
    confirm.click();
    await vi.waitFor(() => expect(state.push).toHaveBeenCalled());
  });
});
