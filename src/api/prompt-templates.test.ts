import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useUserStore, type CurrentUser } from "@/stores/user";
import { getRoutes } from "@/router";
import merchantExamples from "../../mock/data/prompt-templates-v1%3A29.json";
import localExamples from "../../mock/data/prompt-templates-v1%3Asingle-merchant.json";
import {
  copyPromptTemplate,
  deletePromptTemplate,
  listDatasetPromptTemplates,
  getDatasetPromptSettings,
  getDatasetAnnotationProgress,
  getDatasetAnnotationRun,
  getPromptTemplate,
  getRerankAnnotationSettings,
  listPromptTemplates,
  listProjectPromptTemplates,
  savePromptTemplate,
  saveDatasetPromptSettings,
  saveRerankAnnotationSettings,
  submitDatasetAnnotation,
} from "./prompt-templates";

const snapshots = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@/api/mock-storage", () => ({
  readMockStorage: async (key: string) => snapshots.get(key) ?? null,
  compareAndSwapMockStorage: async (
    key: string,
    before: unknown,
    data: unknown,
  ) => {
    if ((snapshots.get(key) ?? null) !== before) return false;
    snapshots.set(key, data);
    return true;
  },
}));

const draft = {
  name: "Scene",
  prompt: "  First line\nSecond line\n",
  description: "",
  types: ["objectDetection", "structuredTags"] as const,
};

/** Simulate the existing authentication boundary with distinct merchant IDs. */
function signIn(
  merchantId: number,
  roleCode = "R0" as CurrentUser["roleCode"],
  userName = "test",
) {
  useUserStore().setUser({
    id: 1,
    merchantId,
    loginName: "test",
    userName,
    roleId: 1,
    roleCode,
    roleName: "test",
    workGroupId: null,
    workGroupName: null,
    jobDescription: null,
    menuTree: [],
  });
}

beforeEach(() => {
  snapshots.clear();
  setActivePinia(createPinia());
  signIn(40);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("提示词模板库", () => {
  it("保存二次重排配置、保护已启用的模板并按商户隔离", async () => {
    const template = await savePromptTemplate(draft);
    await expect(getRerankAnnotationSettings()).resolves.toEqual({
      enabled: false,
    });
    await expect(
      saveRerankAnnotationSettings({ enabled: true }),
    ).rejects.toThrow();
    const enabled = { enabled: true, templateId: template.id };
    await saveRerankAnnotationSettings(enabled);
    await expect(getRerankAnnotationSettings()).resolves.toEqual(enabled);
    await expect(deletePromptTemplate(template.id)).rejects.toThrow(
      "二次重排标注",
    );
    signIn(41);
    await expect(getRerankAnnotationSettings()).resolves.toEqual({
      enabled: false,
    });
    signIn(40);
    const disabled = { ...enabled, enabled: false };
    await saveRerankAnnotationSettings(disabled);
    await expect(getRerankAnnotationSettings()).resolves.toEqual(disabled);
  });
  it("新建与复制使用六位顺序编号，删除后不复用，按商户独立编号", async () => {
    const first = await savePromptTemplate(draft);
    expect(first.id).toBe("000001");
    const copy = await copyPromptTemplate(first.id);
    expect(copy.id).toBe("000002");
    await deletePromptTemplate(copy.id);
    const next = await savePromptTemplate({ ...draft, name: "第二个模板" });
    expect(next.id).toBe("000003");
    signIn(41);
    expect((await savePromptTemplate(draft)).id).toBe("000001");
  });

  it("本地设计账号可在模板库、数据集及项目选择器中读取工作流引用的示例模板", async () => {
    snapshots.set("prompt-templates-v1:29", merchantExamples);
    snapshots.set("prompt-templates-v1:single-merchant", localExamples);
    useUserStore().setLocalDesignAdmin();
    const [projectTemplates, datasetTemplates] = await Promise.all([
      listProjectPromptTemplates(),
      listDatasetPromptTemplates(),
    ]);
    for (const id of ["000001", "000002"]) {
      const original = merchantExamples.templates.find(
        (item) => item.id === id,
      );
      expect(original).toBeDefined();
      expect(await getPromptTemplate(id)).toEqual(original);
      expect(projectTemplates).toContainEqual(original);
      expect(datasetTemplates).toContainEqual(original);
    }
    expect(datasetTemplates).toContainEqual(
      expect.objectContaining({ id: "000003", name: "图片中文描述" }),
    );
    signIn(40);
    expect(await listPromptTemplates()).toEqual([]);
  });

  it("拒绝空类型，允许旧模板读取并补选多个类型", async () => {
    snapshots.set("prompt-templates-v1:40", [
      { id: "legacy", name: "旧模板", prompt: "旧正文", description: "" },
    ]);
    expect((await getPromptTemplate("legacy")).types).toBeUndefined();
    await expect(savePromptTemplate({ ...draft, types: [] })).rejects.toThrow(
      "请选择至少一项类型",
    );
    await savePromptTemplate(draft, "legacy");
    expect((await getPromptTemplate("legacy")).types).toEqual(draft.types);
  });
  it("未设模板可开始，失败只重试余量，提交状态按商户分区", async () => {
    const clock = vi.spyOn(Date, "now");
    try {
      const first = await submitDatasetAnnotation(7, 500);
      const startedAt = Date.parse(first.submittedAt);
      clock.mockReturnValue(startedAt);
      expect(getDatasetAnnotationProgress(first)).toMatchObject({
        completed: 0,
        status: "running",
      });
      await expect(submitDatasetAnnotation(7, 500)).resolves.toEqual(first);
      clock.mockReturnValue(startedAt + 3000);
      expect(getDatasetAnnotationProgress(first)).toEqual({
        completed: 450,
        total: 500,
        status: "failed",
      });
      const retry = await submitDatasetAnnotation(7, 500);
      clock.mockReturnValue(Date.parse(retry.submittedAt));
      expect(getDatasetAnnotationProgress(retry)).toEqual({
        completed: 450,
        total: 500,
        status: "running",
      });
      clock.mockReturnValue(Date.parse(retry.submittedAt) + 3000);
      expect(getDatasetAnnotationProgress(retry)).toEqual({
        completed: 500,
        total: 500,
        status: "completed",
      });
      await expect(getDatasetAnnotationRun(7)).resolves.toEqual(retry);
      await expect(submitDatasetAnnotation(7, 500)).resolves.toEqual(retry);
      const template = await savePromptTemplate(draft);
      await saveDatasetPromptSettings(7, {
        enabled: true,
        templateId: template.id,
      });
      const rerun = await submitDatasetAnnotation(7, 500);
      expect(rerun).toMatchObject({
        total: 500,
        retry: false,
        templateId: template.id,
      });
      clock.mockReturnValue(Date.parse(rerun.submittedAt));
      expect(getDatasetAnnotationProgress(rerun)).toMatchObject({
        completed: 0,
        status: "running",
      });
    } finally {
      clock.mockRestore();
    }
    signIn(41);
    await expect(getDatasetAnnotationRun(7)).resolves.toBeUndefined();
  });
  it("数据集默认关闭，绑定按商户隔离，关闭仍拦截删除，清空后可以删除", async () => {
    const template = await savePromptTemplate(draft);
    expect(await getDatasetPromptSettings(7)).toEqual({ enabled: false });
    await expect(
      saveDatasetPromptSettings(7, { enabled: true }),
    ).rejects.toThrow("请选择提示词模板");
    await saveDatasetPromptSettings(7, {
      enabled: true,
      templateId: template.id,
    });
    await saveDatasetPromptSettings(7, {
      enabled: false,
      templateId: template.id,
    });
    expect(await getDatasetPromptSettings(7)).toEqual({
      enabled: false,
      templateId: template.id,
    });
    await expect(deletePromptTemplate(template.id)).rejects.toThrow(
      "被数据集关联",
    );
    signIn(41);
    expect(await getDatasetPromptSettings(7)).toEqual({ enabled: false });
    await expect(
      saveDatasetPromptSettings(7, { enabled: true, templateId: template.id }),
    ).rejects.toThrow("不存在");
    signIn(40);
    await saveDatasetPromptSettings(7, { enabled: false });
    await deletePromptTemplate(template.id);
    expect(await getDatasetPromptSettings(7)).toEqual({ enabled: false });
  });
  it("直接插入独立副本，重复复制时自动编号，其他商户无法复制原模板", async () => {
    const original = await savePromptTemplate({
      ...draft,
      description: "原说明",
    });
    expect(original.createdAt).toEqual(expect.any(String));
    expect(original.createdBy).toBe("test");
    signIn(40, "R0", "复制员");
    const first = await copyPromptTemplate(original.id);
    const second = await copyPromptTemplate(original.id);
    expect(first).toMatchObject({
      ...draft,
      description: "原说明",
      name: "Scene-副本",
    });
    expect(second.name).toBe("Scene-副本2");
    expect(first.createdAt).toEqual(expect.any(String));
    expect(first.createdBy).toBe("复制员");
    expect(new Set([original.id, first.id, second.id]).size).toBe(3);
    expect(await listPromptTemplates()).toEqual([second, first, original]);
    signIn(41);
    await expect(copyPromptTemplate(original.id)).rejects.toThrow("不存在");
  });

  it("保存、查看、编辑及删除模板，保留正文格式", async () => {
    const item = await savePromptTemplate(draft);
    expect(await getPromptTemplate(item.id)).toMatchObject(draft);
    signIn(40, "R0", "编辑员");
    await savePromptTemplate({ ...draft, name: "Edited" }, item.id);
    expect(await listPromptTemplates()).toEqual([{ ...item, name: "Edited" }]);
    await deletePromptTemplate(item.id);
    expect(await listPromptTemplates()).toEqual([]);
  });

  it("拒绝空正文与同商户重名，其他商户不能读写原记录", async () => {
    const item = await savePromptTemplate(draft);
    await expect(
      savePromptTemplate({ ...draft, prompt: "  " }),
    ).rejects.toThrow("请输入提示词正文");
    await expect(
      savePromptTemplate({ ...draft, name: " scene " }),
    ).rejects.toThrow("同名");
    signIn(41);
    expect(await listPromptTemplates()).toEqual([]);
    await expect(getPromptTemplate(item.id)).rejects.toThrow("不存在");
    await expect(deletePromptTemplate(item.id)).rejects.toThrow("不存在");
    await expect(savePromptTemplate(draft, item.id)).rejects.toThrow("不存在");
    await expect(savePromptTemplate(draft)).resolves.toMatchObject(draft);
  });

  it("正式构建中管理员可注册模板路由，其他账号须有独立权限", async () => {
    vi.stubEnv("DEV", false);
    const template = await savePromptTemplate(draft);
    expect(
      getRoutes(useUserStore().menus).filter((route) =>
        String(route.name).startsWith("prompt-templates"),
      ),
    ).toHaveLength(4);
    signIn(40, "R1");
    expect(
      getRoutes(useUserStore().menus).some(
        (route) => route.name === "prompt-templates",
      ),
    ).toBe(false);
    await expect(listPromptTemplates()).rejects.toThrow(
      "没有提示词模板维护权限",
    );
    await expect(listProjectPromptTemplates()).resolves.toEqual([template]);
    signIn(41, "R1");
    await expect(listProjectPromptTemplates()).resolves.toEqual([]);
  });
});
