import {
  useMockFileStorage,
  failMockFileWrites,
} from "@/test/mock-file-storage";
import { createApp, h, nextTick, type SetupContext } from "vue";
import Antd from "ant-design-vue";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useUserStore } from "@/stores/user";
import ProjectCreate from "./index.vue";
import * as llmApi from "@/api/llm-image-project";
import {
  getProjectDesignRows,
  getCreatedProjectDesignDetail,
  deleteProjectDesign,
} from "@/api/project-design";
import {
  deletePromptTemplate,
  savePromptTemplate,
  type PromptTemplate,
} from "@/api/prompt-templates";

const { push, validate, formMode } = vi.hoisted(() => ({
  formMode: {
    llm: false,
    video: false,
    invalidReviewPercent: false,
    template: undefined as PromptTemplate | undefined,
  },
  push: vi.fn(),
  validate: vi.fn(),
}));
const breadcrumbs = vi.fn<MainLayoutBreadcrumbSetter>();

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
    setup(_props: unknown, { expose, slots }: SetupContext) {
      exposeStep(expose, () => ({
        projectName: "新项目",
        sceneType: "医学影像",
        projectDesc: "说明",
        dateRange: ["2027-01-01", "2027-01-31"],
        projectTypeCategory: formMode.llm ? "large-model" : "image",
        projectType: formMode.llm ? "llm-image-annotation" : "image-2d",
      }));
      return () => h("div", slots["llm-prompt"]?.());
    },
  },
}));
vi.mock("../components/ProjectDataSourceStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose }: SetupContext) {
      return exposeStep(expose, () => ({
        datasetId: 7,
        dataType: formMode.video ? "VIDEO" : "IMAGE",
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
vi.mock("../components/LlmImageSettings.vue", async () => {
  const { createDefaultLlmConfig } = await import(
    "@/api/llm-image-project/defaults"
  );
  return {
    default: {
      setup(_props: unknown, { expose }: SetupContext) {
        expose({
          validate,
          getForm: () => ({
            ...createDefaultLlmConfig(),
            modelId: "design-vision",
            modelName: "视觉模型设计样例",
          }),
          getPromptSnapshot: () => {
            const { id, name, prompt } = formMode.template!;
            return { prompt, promptTemplate: { id, name } };
          },
        });
        return () => h("div");
      },
    },
  };
});
vi.mock("@/api/dataset", () => ({
  getDatasetSamplesApi: async () => ({
    list: [
      {
        id: 42,
        name: "chosen.png",
        imagePath: "/chosen.png",
        width: 200,
        height: 100,
      },
    ],
    ...(formMode.video
      ? {
          list: [0, 0.25].map((timestamp, index) => ({
            id: 42 + index,
            name: `frame-${index}.png`,
            imagePath: `/frame-${index}.png`,
            width: 200,
            height: 100,
            sourceVideo: "uploaded.mp4",
            timestamp,
          })),
        }
      : {}),
    total: formMode.video ? 2 : 1,
    page: 1,
    pageSize: 200,
  }),
}));
vi.mock("@/api/quality-plan", () => ({
  getQualityPlanDetailApi: async () => ({
    id: 8,
    name: "两级抽检",
    levels: [
      { levelOrder: 1, scope: "sample", sampleRate: 30 },
      {
        levelOrder: 2,
        scope: formMode.invalidReviewPercent ? "sample" : "full",
        sampleRate: formMode.invalidReviewPercent ? 0 : undefined,
      },
    ],
  }),
}));
vi.mock("../components/ProjectIterationStep.vue", () => ({
  default: {
    setup(_props: unknown, { expose, slots }: SetupContext) {
      expose({
        validate,
        getForm: () => ({
          preAnnotationEnabled: false,
          iterationEnabled: true,
          iterationConfig: { targetAccuracy: 100, maxRounds: 5 },
        }),
      });
      return () =>
        h("div", [
          "6. 模型服务",
          slots["after-pre-annotation"]?.(),
          slots["model-settings"]?.(),
        ]);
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
  const pinia = createPinia();
  app
    .use(i18n)
    .use(Antd)
    .use(pinia)
    .provide(MAIN_LAYOUT_BREADCRUMB, breadcrumbs);
  useUserStore(pinia).setLocalDesignAdmin();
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
  formMode.llm = false;
  formMode.video = false;
  formMode.invalidReviewPercent = false;
  validate.mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = vi.fn();
  formMode.template = undefined;
});
afterEach(() => dispose());

describe("新建项目二级页面", () => {
  it("按最新业务顺序展示六个区域", async () => {
    const page = mountPage();
    const text = page.textContent ?? "";
    const headings = [
      "1. 基础配置",
      "2. 数据来源",
      "3. 标签模板",
      "4. 质检方案",
      "5. 团队成员",
      "6. 模型服务",
    ];

    headings.forEach((heading, index) => {
      const previousIndex =
        index === 0 ? -1 : text.indexOf(headings[index - 1]);
      expect(text.indexOf(heading)).toBeGreaterThan(previousIndex);
    });
    const path = "/project-management/create";
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path, component: ProjectCreate }],
    });
    await router.push(path);
    expect(
      breadcrumbs.mock.calls[0]?.[0](
        [{ path, title: "新建项目" }],
        router.currentRoute.value,
      ),
    ).toEqual([
      { path: "/project-management", title: "项目管理" },
      { path: "/project-management/create", title: "新建项目" },
    ]);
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

  it("大模型保存实际数据集样本和质检配置且立即初始化试标", async () => {
    formMode.llm = true;
    const page = mountPage();
    const template = (formMode.template = await savePromptTemplate({
      name: "作业模板",
      types: ["objectDetection"],
      prompt: "  原正文\n",
      description: "",
    }));
    button(page, "确认").click();
    await vi.waitFor(() =>
      expect(push).toHaveBeenCalledWith({ name: "project-management" }),
    );
    const created = (await getProjectDesignRows()).find(
      (row) => row.projectName === "新项目",
    )!;
    const detail = await getCreatedProjectDesignDetail(created.projectCode);
    expect(detail?.llmImage).toMatchObject({
      prompt: template.prompt,
      promptTemplate: { id: template.id, name: template.name },
      levelCount: 2,
      reviewPercent: 30,
      reviewPercents: [30, 100],
      trialEnabled: true,
      trialCount: 10,
      samples: [
        {
          id: "42",
          name: "chosen.png",
          imageUrl: "/chosen.png",
          imageWidth: 200,
          imageHeight: 100,
        },
      ],
    });
    const { getLlmProject } = await import("@/api/llm-image-project");
    const execution = await getLlmProject(created.projectCode);
    expect(execution?.tasks[0]?.samples[0]?.id).toBe("42");
    expect(execution?.tasks[0]?.status).toBe("review");
    await expect(deletePromptTemplate(template.id)).rejects.toThrow(
      "被大模型图像标注项目关联",
    );
    await savePromptTemplate({ ...template, prompt: "新正文" }, template.id);
    expect((await getLlmProject(created.projectCode))?.config.prompt).toBe(
      template.prompt,
    );
    expect(
      (await getCreatedProjectDesignDetail(created.projectCode))?.llmImage
        ?.prompt,
    ).toBe(template.prompt);
    await deleteProjectDesign(created.projectCode);
    await expect(deletePromptTemplate(template.id)).resolves.toBeUndefined();
  });

  it("模板正文在最后提交前已修改时不会创建项目", async () => {
    formMode.llm = true;
    const page = mountPage();
    const template = (formMode.template = await savePromptTemplate({
      name: "待复核模板",
      types: ["objectDetection"],
      prompt: "旧正文",
      description: "",
    }));
    await savePromptTemplate({ ...template, prompt: "新正文" }, template.id);
    button(page, "确认").click();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("预览已失效"),
    );
    expect(
      (await getProjectDesignRows()).some(
        (item) => item.projectName === "新项目",
      ),
    ).toBe(false);
  });

  it("视频输入由数据集决定，保留上传阶段生成的所有帧及时间戳", async () => {
    formMode.llm = true;
    formMode.video = true;
    const page = mountPage();
    formMode.template = await savePromptTemplate({
      name: "视频模板",
      types: ["imageDescription"],
      prompt: "视频标注",
      description: "",
    });
    button(page, "确认").click();
    await vi.waitFor(() =>
      expect(push).toHaveBeenCalledWith({ name: "project-management" }),
    );
    const created = (await getProjectDesignRows()).find(
      (row) => row.projectName === "新项目",
    )!;
    const detail = await getCreatedProjectDesignDetail(created.projectCode);
    expect(detail?.llmImage?.inputMode).toBe("video");
    expect(detail?.llmImage?.samples).toMatchObject([
      { id: "42", sourceVideo: "uploaded.mp4", timestamp: 0 },
      { id: "43", sourceVideo: "uploaded.mp4", timestamp: 0.25 },
    ]);
    expect(detail?.llmImage?.samples).toHaveLength(2);
  });

  it("任何质检层级抽检比例无效时阻止创建", async () => {
    formMode.llm = true;
    formMode.invalidReviewPercent = true;
    const page = mountPage();
    formMode.template = await savePromptTemplate({
      name: "质检模板",
      types: ["objectDetection"],
      prompt: "图像标注",
      description: "",
    });
    button(page, "确认").click();
    await flush();
    await flush();
    expect(push).not.toHaveBeenCalled();
    expect(
      (await getProjectDesignRows()).some(
        (row) => row.projectName === "新项目",
      ),
    ).toBe(false);
  });

  it("项目已保存但任务初始化失败时重试不会重复创建项目", async () => {
    formMode.llm = true;
    const initialize = vi
      .spyOn(llmApi, "getLlmProject")
      .mockRejectedValueOnce(new Error("任务写入失败"));
    const page = mountPage();
    formMode.template = await savePromptTemplate({
      name: "试标模板",
      types: ["objectDetection"],
      prompt: "试标正文",
      description: "",
    });
    button(page, "确认").click();
    await vi.waitFor(() => expect(initialize).toHaveBeenCalledTimes(1));
    await flush();
    expect(push).not.toHaveBeenCalled();
    const first = (await getProjectDesignRows()).filter(
      (row) => row.projectName === "新项目",
    );
    expect(first).toHaveLength(1);
    const retry =
      [...page.querySelectorAll<HTMLButtonElement>("button")].find((item) =>
        item.textContent?.includes("重试初始化"),
      ) ?? button(page, "确认");
    retry.click();
    await vi.waitFor(() =>
      expect(push).toHaveBeenCalledWith({ name: "project-management" }),
    );
    expect(
      (await getProjectDesignRows()).filter(
        (row) => row.projectName === "新项目",
      ),
    ).toHaveLength(1);
    initialize.mockRestore();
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
