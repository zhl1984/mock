import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMockFileApi } from "./mock-file-storage";

let root: string;
let fileApi: ReturnType<typeof createMockFileApi>;

/** Recreate both the application modules and the Vite file handler. */
function reload() {
  vi.resetModules();
  fileApi = createMockFileApi(root);
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "management-preview-"));
  vi.stubEnv("MODE", "development");
  vi.stubGlobal("fetch", async (url: string, options?: RequestInit) => {
    const prefix = "/__mock-data/records/";
    expect(url.startsWith(prefix)).toBe(true);
    const input = options?.body ? JSON.parse(String(options.body)) : {};
    const result = await fileApi({
      ...input,
      key: decodeURIComponent(url.slice(prefix.length)),
      method: options?.method ?? "GET",
    });
    return Response.json(result.body, { status: result.status });
  });
  reload();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(root, { recursive: true, force: true });
});

it("重启后保留新增商户和场景，删除后不恢复", async () => {
  const merchants = await import("@/api/merchant");
  const scenarios = await import("@/api/scenario-design");
  const merchant = {
    merchantName: "本地新商户",
    loginName: "local-merchant",
    expireDate: "2027-12-31",
    contact: "测试",
    contactWay: "123",
  };
  const query = { keyword: merchant.loginName, pageNo: 1, pageSize: 10 };
  await merchants.createMerchantApi(merchant);
  const scene = await scenarios.createScenarioDesignApi({
    name: "本地新场景",
    description: "验证重启",
  });
  reload();
  const restored = await import("@/api/merchant");
  const restoredScenes = await import("@/api/scenario-design");
  const { list } = await restored.getMerchantListApi(query);
  expect(list).toMatchObject([merchant]);
  expect(await restoredScenes.getScenarioDesignDetailApi(scene.id)).toEqual(
    scene,
  );
  await restored.deleteMerchantApi(list[0]!.id);
  await restoredScenes.deleteScenarioDesignApi(scene.id);
  reload();
  expect(
    (await (await import("@/api/merchant")).getMerchantListApi(query)).total,
  ).toBe(0);
  await expect(
    (await import("@/api/scenario-design")).getScenarioDesignDetailApi(
      scene.id,
    ),
  ).rejects.toThrow();
});

it("保留手动接入的模型，删除最后一条后仍为空", async () => {
  const api = await import("@/api/model-config");
  const input = {
    modelName: "本地测试模型",
    modelDesc: "保存的描述",
    apiEndpoint: "https://model.example/predict",
    apiProtocol: "HTTP_JSON",
    apiKey: "",
    labels: [],
    selfIterationEnabled: false,
    selfIterationSupported: true,
  };
  await api.createModelConfigApi(input);
  reload();
  const restored = await import("@/api/model-config");
  const { list } = await restored.getModelConfigPageApi();
  expect(list[0]).toMatchObject(input);
  await restored.deleteModelConfigApi(list[0]!.modelId);
  reload();
  const final = await import("@/api/model-config");
  expect((await final.getModelConfigPageApi()).list).toEqual([]);
});

it("本地导入数据集重启后仍可查看，删除后目录和样本入口同时生效", async () => {
  const api = await import("@/api/dataset");
  const file = new File(["demo"], "medical.zip");
  const created = await api.createDatasetImportApi({
    datasetName: "本地导入",
    dataType: "MEDICAL",
    dataFormat: "DICOM",
    source: { fileName: file.name, sizeBytes: file.size },
  });
  expect(created.code).toBe("0");
  const { datasetId, importId, uploadTarget } = created.data!;
  await api.uploadDatasetSource(uploadTarget, file);
  expect((await api.startDatasetImportApi(importId)).code).toBe("0");
  reload();
  const restored = await import("@/api/dataset");
  const { deleteLocalDataset } = await import("@/api/dataset-catalog");
  const row = (await restored.getDatasetListApi()).data!.list.find(
    (item) => item.id === datasetId,
  );
  expect(row?.name).toBe("本地导入");
  expect((await restored.getDatasetSamplesApi({ datasetId })).total).toBe(18);
  await deleteLocalDataset(row!);
  reload();
  const final = await import("@/api/dataset");
  expect(
    (await final.getDatasetListApi()).data?.list.some(
      (item) => item.id === datasetId,
    ),
  ).toBe(false);
  await expect(final.getDatasetSamplesApi({ datasetId })).rejects.toThrow();
});

it("显式保存空标注和空批注后，重启不恢复样例", async () => {
  const api = await import("@/api/image-annotation-mock");
  const sample = await api.readImageAnnotationMock("sample-1");
  await api.saveImageAnnotationMock("sample-1", {
    ...sample,
    results: [],
    comments: [],
    status: "saved",
  });
  reload();
  const restored = await import("@/api/image-annotation-mock");
  expect(await restored.readImageAnnotationMock("sample-1")).toMatchObject({
    results: [],
    comments: [],
    status: "saved",
  });
});

it("标注类型和关联配置跨重启保留，删除后不加载原记录", async () => {
  const types = await import("@/api/development-config");
  const scenarios = await import("@/api/scenario");
  const query = { keyword: "文件类型", pageNo: 1, pageSize: 10 };
  await types.createAnnotationTypeApi({
    annotationTypeName: query.keyword,
    designerId: 1,
    dataFormat: "DICOM",
  });
  const typeId = (await types.getAnnotationTypePageApi(query)).list[0]!
    .annotationTypeId;
  await scenarios.createScenarioApi({
    sceneName: "关联场景",
    sceneDesc: "测试配置回读",
    annotationTypeId: typeId,
    qualityPlanId: 1,
    labelModels: [],
    ruleMappings: [],
  });
  reload();
  const restored = await import("@/api/scenario");
  const { list } = await restored.getScenarioListApi({ keyword: "关联场景" });
  expect(list).toMatchObject([
    { annotationTypeId: typeId, annotationTypeName: query.keyword },
  ]);
  await restored.deleteScenarioApi(String(list[0]!.sceneId));
  await (
    await import("@/api/development-config")
  ).deleteAnnotationTypeApi(typeId);
  reload();
  expect(
    (
      await (
        await import("@/api/development-config")
      ).getAnnotationTypePageApi(query)
    ).total,
  ).toBe(0);
});

it("工作流的新增和删除经重新加载后保留", async () => {
  const api = await import("@/api/ops-workflows");
  const saved = await api.saveWorkflow({
    name: "本地流程",
    description: "测试",
    creator: "管理员",
    graph: { nodes: [], links: [] },
  });
  reload();
  const restored = await import("@/api/ops-workflows");
  expect(await restored.getWorkflow(saved.id)).toEqual(saved);
  await restored.deleteWorkflow(saved.id);
  reload();
  expect(
    await (await import("@/api/ops-workflows")).getWorkflow(saved.id),
  ).toBeNull();
});

it("组织数据保留成员归属和权限，删除后不恢复", async () => {
  const api = await import("@/api/member-management");
  const group = await api.createWorkGroupApi({ groupName: "本地分组" });
  const role = await api.saveRoleApi(null, "本地角色", "备注", [
    "model-config",
  ]);
  const member = await api.createMemberApi({
    loginName: "local-test",
    userName: "本地成员",
    roleId: role.id,
    workGroupId: group.id,
  });
  reload();
  const restored = await import("@/api/member-management");
  expect(
    (await restored.getWorkGroupDetailApi(group.id)).members,
  ).toMatchObject([{ id: member.id, roleName: role.roleName }]);
  expect(await restored.getRolePermissionsApi(role.id)).toEqual(role);
  await restored.deleteMemberApi(member.id);
  await restored.deleteWorkGroupApi(group.id);
  await restored.deleteRoleApi(role.id);
  reload();
  const final = await import("@/api/member-management");
  expect((await final.getMemberListApi({ keyword: "local-test" })).total).toBe(
    0,
  );
  await expect(final.getWorkGroupDetailApi(group.id)).rejects.toThrow();
  await expect(final.getRolePermissionsApi(role.id)).rejects.toThrow();
});

it("标签模板和标签属性重载后恢复，删除的样例不会回到列表", async () => {
  const templates = await import("@/views/label-management/mock-data");
  const label = await import("@/api/label");
  const template = await templates.createLabelTemplateMock({
    name: "本地标签模板",
    description: "本地描述",
    category: "image",
    dataType: "image-2d",
  });
  const node = await label.createLabelTreeNodeApi({
    nodeType: "LABEL",
    nodeName: "本地标签",
    parentId: 101,
  });
  reload();
  const restoredTemplates = await import("@/views/label-management/mock-data");
  const restoredLabels = await import("@/api/label");
  expect(await restoredTemplates.getLabelTemplateMock(template.id)).toEqual(
    template,
  );
  expect((await restoredLabels.getLabelDetailApi(node.id)).labelName).toBe(
    "本地标签",
  );
  await restoredTemplates.deleteLabelTemplateMock(template.id);
  await restoredTemplates.deleteLabelTemplateMock("0001");
  await restoredLabels.deleteLabelTreeNodeApi(node.id);
  reload();
  const finalTemplates = await import("@/views/label-management/mock-data");
  expect(await finalTemplates.getLabelTemplateMock(template.id)).toBeNull();
  expect(await finalTemplates.getLabelTemplateMock("0001")).toBeNull();
  await expect(
    (await import("@/api/label")).getLabelDetailApi(node.id),
  ).rejects.toThrow();
});

it("提示词模板按商户保存编辑和删除结果", async () => {
  async function load() {
    const { createPinia, setActivePinia } = await import("pinia");
    const { useUserStore } = await import("@/stores/user");
    setActivePinia(createPinia());
    useUserStore().setUser({
      id: 1,
      merchantId: 40,
      loginName: "test",
      userName: "管理员",
      roleId: 1,
      roleCode: "R0",
      roleName: "管理员",
      workGroupId: null,
      workGroupName: null,
      jobDescription: null,
      menuTree: [],
    });
    return import("@/api/prompt-templates");
  }
  const input = {
    name: "本地提示词",
    prompt: "初始正文",
    description: "",
    types: ["imageDescription"] as const,
  };
  const item = await (await load()).savePromptTemplate(input);
  reload();
  const restored = await load();
  expect((await restored.getPromptTemplate(item.id)).prompt).toBe(input.prompt);
  await restored.savePromptTemplate(
    { ...input, prompt: "修改后的正文" },
    item.id,
  );
  reload();
  const edited = await load();
  expect((await edited.getPromptTemplate(item.id)).prompt).toBe("修改后的正文");
  await edited.deletePromptTemplate(item.id);
  reload();
  await expect((await load()).getPromptTemplate(item.id)).rejects.toThrow();
});

it("规则和质检方案重载后保留修改，已删除样例不恢复", async () => {
  const rules = await import("@/api/rule");
  const plans = await import("@/api/quality-plan");
  const existing = (await rules.getRuleDetailApi(100)).data;
  await rules.updateRuleApi(100, { ...existing, ruleName: "已修改的规则" });
  const sample = await plans.getQualityPlanDetailApi(2);
  await plans.updateQualityPlanApi(2, { ...sample, name: "已修改的方案" });
  reload();
  const restoredRules = await import("@/api/rule");
  const restoredPlans = await import("@/api/quality-plan");
  expect((await restoredRules.getRuleDetailApi(100)).data.ruleName).toBe(
    "已修改的规则",
  );
  expect((await restoredPlans.getQualityPlanDetailApi(2)).name).toBe(
    "已修改的方案",
  );
  await restoredRules.deleteRuleApi(100);
  await restoredPlans.deleteQualityPlanApi(2);
  reload();
  await expect(
    (await import("@/api/rule")).getRuleDetailApi(100),
  ).rejects.toThrow();
  await expect(
    (await import("@/api/quality-plan")).getQualityPlanDetailApi(2),
  ).rejects.toThrow();
});
