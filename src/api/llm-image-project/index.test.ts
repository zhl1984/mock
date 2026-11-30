import { useMockFileStorage } from "@/test/mock-file-storage";
useMockFileStorage();
import { describe, it, expect } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useUserStore } from "@/stores/user";
import {
  deletePromptTemplate,
  savePromptTemplate,
  type PromptTemplate,
} from "@/api/prompt-templates";
import { createProjectDesign } from "@/api/project-design";
import { embodiedProjectDesignSeed } from "@/api/project-design-seed";
import {
  createDefaultLlmConfig,
  getLlmProject,
  getLlmWorkbenchContext,
  saveLlmSampleResult,
  reviewLlmSample,
  decideLlmTask,
  getLlmPublishedResults,
} from "./index";
import { getProjectTaskMockRows } from "@/views/task-management/project-task-mock";

/** 项目配置保存到原项目记录，API首次读取自动生成真实试标成员。 */
async function create(template?: PromptTemplate) {
  const config = createDefaultLlmConfig();
  // 无模板的样例覆盖历史项目的恢复；新模板项目保存自己的独立快照。
  if (template) {
    config.promptTemplate = { id: template.id, name: template.name };
    config.prompt = template.prompt;
  }
  config.modelId = "design";
  config.modelName = "设计服务";
  config.levelCount = 1;
  config.samples = Array.from({ length: 12 }, (_, i) => ({
    id: String(i + 1),
    name: "图片" + (i + 1),
    imageUrl: "/image.png",
    imageWidth: 100,
    imageHeight: 100,
  }));
  return createProjectDesign({
    ...embodiedProjectDesignSeed,
    projectType: "llm-image-annotation",
    projectName: "大模型道路",
    datasetId: 910001,
    batchSize: 5,
    llmImage: config,
    labelTemplate: undefined,
  });
}
describe("原项目与LLM任务适配", () => {
  it("不同商户的同号模板不会被其他商户的项目阻止删除", async () => {
    setActivePinia(createPinia());
    const store = useUserStore();
    store.setLocalDesignAdmin();
    const admin = { ...store.user!, menuTree: [] };
    const input = {
      name: "道路标注",
      types: ["objectDetection"],
      prompt: "正文",
      description: "",
    } as const;
    const first = await savePromptTemplate(input);
    await create(first);
    await expect(deletePromptTemplate(first.id)).rejects.toThrow(
      "被大模型图像标注项目关联",
    );
    store.setUser({ ...admin, merchantId: 40 });
    const second = await savePromptTemplate(input);
    expect(second.id).toBe(first.id);
    await deletePromptTemplate(second.id);
  });

  it("新建后自动完成试标，对应质检任务保持待人工审核，成员数准确", async () => {
    const detail = await create();
    const p = await getLlmProject(detail.projectCode);
    expect(p?.tasks.map((t) => t.samples.length)).toEqual([10, 2]);
    const rows = await getProjectTaskMockRows(detail.projectCode);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({
      type: "annotation",
      status: "completed",
      sampleTotal: 10,
    });
    expect(rows[1]).toMatchObject({
      type: "review",
      status: "running",
      processedSamples: 0,
    });
    expect(rows[2]).toMatchObject({
      type: "annotation",
      status: "pending",
      sampleTotal: 2,
    });
  });
  it("2D审核上下文按任务确定模式，禁止过期编辑，最终通过才在数据集中出现", async () => {
    setActivePinia(createPinia());
    useUserStore().setLocalDesignAdmin();
    const template = await savePromptTemplate({
      name: "道路标注",
      types: ["objectDetection"],
      prompt: "原模板正文",
      description: "",
    });
    const detail = await create(template),
      p = (await getLlmProject(detail.projectCode))!;
    const task = p.tasks[0]!,
      reviewId = task.reviewTaskIds[0]!;
    const ctx = await getLlmWorkbenchContext(detail.projectCode, reviewId, "1");
    expect(ctx).toMatchObject({ reviewLevel: 1, canEdit: true });
    const changed = {
      objects: [],
      tags: { weather: "雨天" },
      caption: "人工修订",
    };
    await saveLlmSampleResult(
      detail.projectCode,
      reviewId,
      "1",
      changed,
      ctx.project.revision,
    );
    await expect(
      saveLlmSampleResult(
        detail.projectCode,
        reviewId,
        "1",
        changed,
        ctx.project.revision,
      ),
    ).rejects.toThrow();
    expect(await getLlmPublishedResults(detail.datasetId, "1")).toHaveLength(0);
    for (const sample of task.samples)
      await reviewLlmSample(detail.projectCode, reviewId, sample.id, "pass");
    await savePromptTemplate(
      { ...template, prompt: "已修改正文" },
      template.id,
    );
    await decideLlmTask(detail.projectCode, reviewId, "pass");
    expect(await getLlmPublishedResults(detail.datasetId, "1")).toHaveLength(1);
    const context = await getLlmWorkbenchContext(
      detail.projectCode,
      reviewId,
      "1",
    );
    expect(context.canEdit).toBe(false);
    expect(context.sample.result?.raw).not.toEqual(changed);
    expect(context.project.tasks[1]?.generation).toBe("ready");
    expect(context.project.config.prompt).toBe(template.prompt);
    expect(
      await getLlmPublishedResults(detail.datasetId + 1, "1"),
    ).toHaveLength(0);
  });
});
