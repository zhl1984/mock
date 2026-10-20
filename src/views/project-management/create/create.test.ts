import {
  useMockFileStorage,
  failMockFileWrites,
} from "@/test/mock-file-storage";
import { createApp, h, nextTick, type SetupContext } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ProjectCreate from "./index.vue";
import {
  getProjectDesignRows,
  getCreatedProjectDesignDetail,
} from "@/api/project-design";

const { push, validate } = vi.hoisted(() => ({
  push: vi.fn(),
  validate: vi.fn(),
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return { ...actual, useRouter: () => ({ push }) };
});

function exposeStep(expose: SetupContext["expose"], getForm: () => object) {
  expose({ validate, getForm });
  return () => h("div");
}

vi.mock("../components/ProjectBasicInfoStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose }: SetupContext) {
      return exposeStep(expose, () => ({
        projectName: "新项目",
        sceneType: "医学影像",
        projectDesc: "说明",
        dateRange: ["2027-01-01", "2027-01-31"],
        projectTypeCategory: "image",
        projectType: "image-2d",
      }));
    },
  },
}));
vi.mock("../components/ProjectDataSourceStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose }: SetupContext) {
      return exposeStep(expose, () => ({
        datasetId: 7,
        dataType: "IMAGE",
        batchSize: 100,
      }));
    },
  },
}));
vi.mock("../components/ProjectMemberStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose }: SetupContext) {
      return exposeStep(expose, () => ({
        memberUserIds: [5, 6],
        annotatorUserId: 5,
        reviewerUserIds: [6],
      }));
    },
  },
}));
vi.mock("../components/ProjectLabelTemplateStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose }: SetupContext) {
      return exposeStep(expose, () => ({ labelTemplateId: "general" }));
    },
  },
}));
vi.mock("../components/ProjectQualityPlanStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose }: SetupContext) {
      return exposeStep(expose, () => ({ qualityPlanId: 8 }));
    },
  },
}));
vi.mock("../components/ProjectIterationStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose }: SetupContext) {
      expose({
        validate,
        getForm: () => ({
          preAnnotationEnabled: false,
          iterationEnabled: true,
          iterationConfig: { targetAccuracy: 100, maxRounds: 5 },
        }),
      });
      return () => h("div", "6. 模型服务");
    },
  },
}));

let dispose = () => {};

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

function mountPage(): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectCreate);
  app.use(i18n).use(Antd).provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  return container;
}

function button(container: HTMLElement, name: string): HTMLButtonElement {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === name,
  )!;
}

useMockFileStorage();

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  validate.mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => dispose());

describe("新建项目二级页面", () => {
  it("按最新业务顺序展示六个区域", () => {
    const page = mountPage();
    const text = page.textContent ?? "";
    const headings = [
      "1. 基础配置",
      "2. 数据来源",
      "3. 标签模版",
      "4. 质检方案",
      "5. 团队成员",
      "6. 模型服务",
    ];

    headings.forEach((heading, index) => {
      const previousIndex =
        index === 0 ? -1 : text.indexOf(headings[index - 1]);
      expect(text.indexOf(heading)).toBeGreaterThan(previousIndex);
    });
  });

  it("校验失败保留页面并阻止完成", async () => {
    validate.mockRejectedValueOnce(new Error("必填"));
    const page = mountPage();
    button(page, "确认").click();
    await flush();
    expect(push).not.toHaveBeenCalled();
  });

  it("所有区域校验通过后返回列表", async () => {
    const page = mountPage();
    button(page, "确认").click();
    await flush();
    expect(validate).toHaveBeenCalledTimes(6);
    await vi.waitFor(() =>
      expect(push).toHaveBeenCalledWith({ name: "project-management" }),
    );
    sessionStorage.clear();
    const created = (await getProjectDesignRows()).find(
      (row) => row.projectName === "新项目",
    )!;
    expect(created).toBeDefined();
    expect(
      await getCreatedProjectDesignDetail(created.projectCode),
    ).toMatchObject({
      projectName: "新项目",
      projectDesc: "说明",
      datasetId: 7,
      startDate: "2027-01-01",
      deadline: "2027-01-31",
      annotatorUserIds: [5],
      qualityUserIds: { first: [6] },
    });
  });

  it("存储失败保留表单并且不返回列表", async () => {
    const original = await getProjectDesignRows();
    failMockFileWrites();
    const page = mountPage();
    button(page, "确认").click();
    await flush();
    expect(push).not.toHaveBeenCalled();
    expect(await getProjectDesignRows()).toEqual(original);
    vi.restoreAllMocks();
  });

  it("取消直接返回列表", async () => {
    const page = mountPage();
    button(page, "取消").click();
    await flush();
    expect(push).toHaveBeenCalledWith({ name: "project-management" });
  });
});
