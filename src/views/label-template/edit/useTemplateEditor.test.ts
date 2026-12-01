import { createApp, h, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getLabelTemplateDetailApi,
  getLabelTemplateToolsApi,
  getLabelTemplateModelLabelsApi,
  saveLabelTemplateApi,
} from "@/api/label-template";
import type { LabelTemplateDetail } from "@/types/label-template";
import utils from "@/utils";
import { useTemplateEditor } from "./useTemplateEditor";
import { useTemplateJsonEditor } from "./useTemplateJsonEditor";
import { LABEL_COLOR_PRESETS } from "./label-colors";
import { message, Modal } from "ant-design-vue";

vi.mock("@/api/label-template", () => ({
  getLabelTemplateDetailApi: vi.fn(),
  getLabelTemplateToolsApi: vi.fn(),
  getLabelTemplateModelLabelsApi: vi.fn(),
  saveLabelTemplateApi: vi.fn(),
}));
vi.mock("@/locales", () => ({ i18n: { global: { t: (key: string) => key } } }));
vi.mock("ant-design-vue", () => ({
  Modal: { confirm: vi.fn() },
  message: { error: vi.fn() },
}));
const detailApi = vi.mocked(getLabelTemplateDetailApi);
const toolsApi = vi.mocked(getLabelTemplateToolsApi);
const modelApi = vi.mocked(getLabelTemplateModelLabelsApi);
const saveApi = vi.mocked(saveLabelTemplateApi);
const cleanup: (() => void)[] = [];

/** 每个测试独立详情，包含普通/全局标签及映射以验证跨分组编辑。 */
function fixture(): LabelTemplateDetail {
  return {
    id: "1",
    name: "原模板",
    categoryId: "image",
    categoryName: "图像",
    typeId: "1",
    typeName: "矩形框",
    typeCode: "IMAGE_2D",
    modelMatched: true,
    creatorName: "测试",
    description: "不可修改描述",
    labels: [
      {
        id: "101",
        name: "车辆",
        color: "#1677ff",
        toolId: "1",
        properties: [
          {
            id: "201",
            name: "数量",
            type: "number",
            defaultValue: 0,
            min: 0,
            max: 10,
            unit: "辆",
            required: true,
            readonly: false,
          },
        ],
      },
    ],
    globalLabels: [
      {
        id: "102",
        name: "场景属性",
        color: "#1677ff",
        properties: [],
      },
    ],
    mappings: [
      { labelId: "101", modelLabelId: "1001" },
      { labelId: "102", modelLabelId: "1002" },
    ],
    actionSegments: [],
  };
}

/** 挂载真实生命周期，卸载后在途响应不能继续污染当前编辑器。 */
function mountEditor() {
  let state!: ReturnType<typeof useTemplateEditor>;
  let json!: ReturnType<typeof useTemplateJsonEditor>;
  const app = createApp({
    setup() {
      state = useTemplateEditor();
      json = useTemplateJsonEditor(state);
      return () => h("div");
    },
  });
  app.mount(document.createElement("div"));
  cleanup.push(() => app.unmount());
  return { ...state, json };
}

/** 手动延迟保存，重现双击提交和离开页面后才返回的场景。 */
function deferred() {
  let resolve!: (detail: LabelTemplateDetail) => void;
  const promise = new Promise<LabelTemplateDetail>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
beforeEach(() => {
  vi.clearAllMocks();
  detailApi.mockImplementation(async () => fixture());
  toolsApi.mockResolvedValue([{ id: "1", name: "矩形框" }]);
  modelApi.mockResolvedValue([{ id: "1001", name: "车辆" }]);
  saveApi.mockImplementation(async (_id, input) => ({
    ...fixture(),
    ...utils.cloneDeep(input),
  }));
});

describe("模板 JSON 与编辑草稿协作", () => {
  it("往返同步同一草稿，保留未确认新增行且不提前更新基线或保存", async () => {
    const state = mountEditor();
    await state.load("1");
    state.addLabel();
    state.visiblePendingLabels.value[0]!.name = "暂存标签";
    state.draft.value!.name = "表单改名";
    await state.json.changeMode("json");
    expect(state.json.jsonText.value).toContain("表单改名");
    expect(state.json.jsonText.value).not.toContain("暂存标签");
    state.json.jsonText.value = state.json.jsonText.value.replace(
      "表单改名",
      "JSON改名",
    );
    await state.json.changeMode("edit");
    expect(state.draft.value!.name).toBe("JSON改名");
    expect(state.draft.value!.description).toBe("不可修改描述");
    expect(state.baseline.value!.name).toBe("原模板");
    expect(state.visiblePendingLabels.value[0]!.name).toBe("暂存标签");
    expect(saveApi).not.toHaveBeenCalled();
  });

  it("语法和结构错误阻止切换及应用，原文和草稿均不丢失", async () => {
    const state = mountEditor();
    await state.load("1");
    await state.json.changeMode("json");
    for (const invalid of ['{"name":', '{"labels":null}']) {
      state.json.jsonText.value = invalid;
      await state.json.changeMode("edit");
      expect(await state.json.applyJson()).toBe(false);
      expect(state.json.mode.value).toBe("json");
      expect(state.json.jsonText.value).toBe(invalid);
      expect(state.json.jsonError.value).not.toBe("");
      expect(message.error).toHaveBeenLastCalledWith(
        state.json.jsonError.value,
      );
      expect(state.draft.value!.name).toBe("原模板");
    }
    expect(saveApi).not.toHaveBeenCalled();
  });

  it("业务必填在保存时拦截，允许未完成配置切回表单继续编辑", async () => {
    const state = mountEditor();
    await state.load("1");
    await state.json.changeMode("json");
    state.json.jsonText.value = state.json.jsonText.value.replace(
      '"labelName": "车辆"',
      '"labelName": ""',
    );
    expect(await state.json.applyJson()).toBe(true);
    expect(await state.save()).toBe(false);
    expect(state.json.mode.value).toBe("json");
    expect(state.issue.value?.field).toBe("labelName");
    expect(message.error).toHaveBeenCalledWith(state.issue.value?.messageKey);
    expect(await state.save()).toBe(false);
    expect(message.error).toHaveBeenCalledTimes(2);
    expect(saveApi).not.toHaveBeenCalled();
    await state.json.changeMode("edit");
    expect(state.selectedLabel.value!.name).toBe("");
    expect(state.json.mode.value).toBe("edit");
  });

  it("JSON 删除标签后修复选择，API 失败保留原文，重试采用成功回显", async () => {
    const state = mountEditor();
    await state.load("1");
    await state.json.changeMode("json");
    const input: { templateName: string; labels: { labelType: string }[] } =
      JSON.parse(state.json.jsonText.value);
    input.templateName = "新名称";
    input.labels = input.labels.filter((label) => label.labelType === "GLOBAL");
    state.json.jsonText.value = JSON.stringify(input);
    expect(await state.json.applyJson()).toBe(true);
    expect(state.selectedLabel.value).toBeUndefined();
    expect(state.selectedIds.value).toEqual({
      labels: "",
      globalLabels: "102",
      actionSegments: "",
    });
    saveApi.mockRejectedValueOnce(new Error("后端拒绝"));
    expect(await state.save()).toBe(false);
    expect(state.json.jsonText.value).toBe(JSON.stringify(input));
    expect(state.baseline.value!.name).toBe("原模板");
    expect(await state.save()).toBe(true);
    state.json.refreshText();
    expect(JSON.parse(state.json.jsonText.value)).toEqual(input);
    expect(saveApi.mock.calls[1]![1]).toMatchObject({
      name: "新名称",
      labels: [],
      globalLabels: [{ id: "102" }],
    });
    expect(state.baseline.value!.name).toBe("新名称");
  });

  it("JSON 关闭匹配先确认，取消不应用，确认后保留映射且不自动保存", async () => {
    const state = mountEditor();
    await state.load("1");
    await state.json.changeMode("json");
    state.json.jsonText.value = state.json.jsonText.value.replace(
      '"modelMatchEnabled": 1',
      '"modelMatchEnabled": 0',
    );
    const cancelled = state.json.changeMode("edit");
    expect(state.json.busy.value).toBe(true);
    expect(state.draft.value!.modelMatched).toBe(true);
    vi.mocked(Modal.confirm).mock.calls[0]![0].onCancel?.();
    await cancelled;
    expect(state.json.mode.value).toBe("json");
    expect(state.draft.value!.modelMatched).toBe(true);
    const accepted = state.json.changeMode("edit");
    vi.mocked(Modal.confirm).mock.calls[1]![0].onOk?.();
    await accepted;
    expect(state.json.mode.value).toBe("edit");
    expect(state.draft.value!.modelMatched).toBe(false);
    expect(state.draft.value!.mappings).toEqual(fixture().mappings);
    expect(saveApi).not.toHaveBeenCalled();
  });

  it("路由切换关闭 JSON 确认框，迟到的确认不能覆盖新模板", async () => {
    const destroy = vi.fn();
    vi.mocked(Modal.confirm).mockReturnValue({ destroy, update: vi.fn() });
    const state = mountEditor();
    await state.load("1");
    await state.json.changeMode("json");
    state.json.jsonText.value = state.json.jsonText.value.replace(
      '"modelMatchEnabled": 1',
      '"modelMatchEnabled": 0',
    );
    const pending = state.json.changeMode("edit");
    detailApi.mockResolvedValueOnce({ ...fixture(), id: "2" });
    await state.load("2");
    await pending;
    vi.mocked(Modal.confirm).mock.calls[0]![0].onOk?.();
    expect(destroy).toHaveBeenCalled();
    expect(state.draft.value!.id).toBe("2");
    expect(state.draft.value!.modelMatched).toBe(true);
    expect(state.json.jsonText.value).toBe("");
    expect(state.json.mode.value).toBe("edit");
  });
});
afterEach(() => {
  cleanup.splice(0).forEach((unmount) => unmount());
  vi.restoreAllMocks();
});

describe("模板统一草稿与手动保存", () => {
  it("新增避开本组确认及暂存颜色，确认、复制和手动改色保留结果", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const [first, second, third] = LABEL_COLOR_PRESETS;
    const detail = fixture();
    detail.labels[0]!.color = first.color;
    detail.globalLabels[0]!.color = second.color;
    detailApi.mockResolvedValueOnce(detail);
    const state = mountEditor();
    await state.load("1");
    state.addLabel();
    const pending = state.visiblePendingLabels.value[0]!;
    expect(pending.color).toBe(second.color);
    state.addLabel();
    expect(state.visiblePendingLabels.value[1]!.color).toBe(third.color);

    pending.name = "随机色标签";
    state.confirmLabel(pending.id);
    expect(state.selectedLabel.value!.color).toBe(second.color);
    state.duplicateLabel(pending.id);
    expect(state.selectedLabel.value!.color).toBe(second.color);

    state.removePendingLabel(state.visiblePendingLabels.value[0]!.id);
    state.addLabel();
    const manual = state.visiblePendingLabels.value[0]!;
    expect(manual.color).toBe(third.color);
    manual.name = "手选颜色标签";
    manual.color = "#123456";
    state.confirmLabel(manual.id);
    expect(state.selectedLabel.value!.color).toBe("#123456");

    state.removeLabel("101");
    state.addLabel();
    expect(state.visiblePendingLabels.value[0]!.color).toBe(first.color);
  });

  it.each(["labels", "globalLabels"] as const)(
    "%s 新增输入与详情、计数及保存隔离，确认后才显示详情",
    async (group) => {
      const state = mountEditor();
      await state.load("1");
      state.activeTab.value = group;
      const selectedId = state.selectedLabel.value!.id;
      state.addLabel();
      const pending = state.visiblePendingLabels.value[0]!;
      pending.name = "  暂存标签  ";
      expect(state.selectedLabel.value!.id).toBe(selectedId);
      expect(state.visibleLabels.value).toHaveLength(1);
      expect(
        state.draft.value![group].some((label) => label.id === pending.id),
      ).toBe(false);
      state.activeTab.value = "models";
      expect(await state.save()).toBe(true);
      expect(saveApi.mock.calls[0]![1][group]).toHaveLength(1);
      expect(saveApi.mock.calls[0]![1].mappings).toEqual(fixture().mappings);
      state.activeTab.value = group;
      expect(state.visiblePendingLabels.value[0]!.name).toBe("  暂存标签  ");
      state.confirmLabel(pending.id);
      state.confirmLabel(pending.id);
      expect(state.visiblePendingLabels.value).toEqual([]);
      expect(state.visibleLabels.value).toHaveLength(2);
      expect(state.selectedLabel.value?.name).toBe("暂存标签");
      pending.name = "旧暂存对象不应再影响详情";
      expect(state.selectedLabel.value?.name).toBe("暂存标签");
      state.selectedLabel.value!.toolId = "1";
      if (group === "globalLabels")
        expect(state.selectedLabel.value!.color).toBeUndefined();
      state.draft.value!.mappings.push({
        labelId: pending.id,
        modelLabelId: "1003",
      });
      expect(await state.save()).toBe(true);
      expect(saveApi.mock.calls[1]![1][group][1]!.name).toBe("暂存标签");
    },
  );
  it("空组新增前不显示详情，空名不能确认，删除暂存不改变草稿", async () => {
    detailApi.mockResolvedValueOnce({ ...fixture(), labels: [], mappings: [] });
    const state = mountEditor();
    await state.load("1");
    state.addLabel();
    const pending = state.visiblePendingLabels.value[0]!;
    pending.name = "  ";
    state.confirmLabel(pending.id);
    expect(state.selectedLabel.value).toBeUndefined();
    expect(state.visibleLabels.value).toEqual([]);
    expect(state.visiblePendingLabels.value).toHaveLength(1);
    state.removePendingLabel(pending.id);
    expect(state.visiblePendingLabels.value).toEqual([]);
    expect(state.draft.value!.labels).toEqual([]);
  });
  it("两组暂存独立，切换保留，重载模板清理全部暂存", async () => {
    const state = mountEditor();
    await state.load("1");
    state.addLabel();
    state.visiblePendingLabels.value[0]!.name = "自定义暂存";
    state.activeTab.value = "globalLabels";
    expect(state.visiblePendingLabels.value).toEqual([]);
    state.addLabel();
    state.visiblePendingLabels.value[0]!.name = "全局暂存";
    state.activeTab.value = "labels";
    expect(state.visiblePendingLabels.value[0]!.name).toBe("自定义暂存");
    await state.load("2");
    expect(state.visiblePendingLabels.value).toEqual([]);
    state.activeTab.value = "globalLabels";
    expect(state.visiblePendingLabels.value).toEqual([]);
  });
  it("全局无工具和颜色可保存，连续复制生成独立且不重名的副本", async () => {
    const state = mountEditor();
    await state.load("1");
    state.draft.value!.modelMatched = false;
    state.activeTab.value = "globalLabels";
    delete state.selectedLabel.value!.color;
    state.duplicateLabel("102");
    state.duplicateLabel("102");
    expect(
      new Set(state.draft.value!.globalLabels.map((label) => label.name)).size,
    ).toBe(3);
    expect(
      state.draft.value!.globalLabels.every(
        (label) => label.color === undefined,
      ),
    ).toBe(true);
    expect(await state.save()).toBe(true);
    for (const label of saveApi.mock.calls[0]![1].globalLabels) {
      expect(label).not.toHaveProperty("toolId");
      expect(label).not.toHaveProperty("toolName");
    }
  });
  it("三 Tab 保留草稿，模型页保存重名错误定位到标签分组", async () => {
    const state = mountEditor();
    await state.load("1");
    state.selectedLabel.value!.name = "已编辑";
    state.activeTab.value = "globalLabels";
    state.duplicateLabel("102");
    state.selectedLabel.value!.name = "场景属性";
    state.activeTab.value = "models";
    await nextTick();
    expect(state.draft.value!.labels[0]!.name).toBe("已编辑");
    expect(await state.save()).toBe(false);
    expect(state.activeTab.value).toBe("globalLabels");
    expect(state.issue.value?.messageKey).toContain("labelNameDuplicate");
    expect(saveApi).not.toHaveBeenCalled();
  });
  it("复制时避开另一分组的同名副本，副本未匹配模型也可保存", async () => {
    const state = mountEditor();
    await state.load("1");
    const baseName = `车辆labelTemplate.copySuffix`;
    state.draft.value!.globalLabels[0]!.name = baseName;
    state.duplicateLabel("101");
    expect(state.selectedLabel.value!.name).toBe(`${baseName}2`);
    const copiedId = state.selectedLabel.value!.id;
    expect(await state.save()).toBe(true);
    expect(saveApi).toHaveBeenCalledOnce();
    expect(
      saveApi.mock.calls[0]![1].mappings.some(
        (mapping) => mapping.labelId === copiedId,
      ),
    ).toBe(false);
  });
  it("保存两组有效映射，重进恢复关系并过滤已删除标签", async () => {
    const state = mountEditor();
    await state.load("1");
    state.draft.value!.mappings.push({ labelId: "missing", modelLabelId: "" });
    state.activeTab.value = "models";
    expect(await state.save()).toBe(true);
    const submitted = saveApi.mock.calls[0]![1];
    expect(submitted.mappings).toEqual(fixture().mappings);
    detailApi.mockResolvedValueOnce({
      ...fixture(),
      ...utils.cloneDeep(submitted),
    });
    await state.load("1");
    expect(state.draft.value!.mappings).toEqual(submitted.mappings);
  });
  it("模型候选失败不丢草稿，支持重试，缓存成功结果", async () => {
    const state = mountEditor();
    await state.load("1");
    expect(modelApi).not.toHaveBeenCalled();
    modelApi.mockRejectedValueOnce(new Error("候选加载失败"));
    await state.loadModelLabels();
    expect(modelApi).toHaveBeenLastCalledWith(state.draft.value!.typeId);
    expect(toolsApi).toHaveBeenLastCalledWith(state.draft.value!.typeId);
    expect(state.modelLoadError.value).toBe("候选加载失败");
    expect(message.error).toHaveBeenCalledExactlyOnceWith("候选加载失败");
    expect(state.draft.value!.name).toBe("原模板");
    await state.loadModelLabels();
    expect(state.modelLoadError.value).toBe("");
    expect(state.modelLabels.value).toHaveLength(1);
    state.activeTab.value = "models";
    await nextTick();
    expect(modelApi).toHaveBeenCalledTimes(2);
  });
  it("切换模板后迟到的模型候选不覆盖新模板", async () => {
    const state = mountEditor();
    await state.load("1");
    let resolve!: (labels: { id: string; name: string }[]) => void;
    modelApi.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const pending = state.loadModelLabels();
    await state.load("2");
    resolve([{ id: "stale", name: "旧候选" }]);
    await pending;
    expect(state.modelLabels.value).toEqual([]);
    expect(state.modelLoading.value).toBe(false);
  });
  it("关闭未保存可恢复关系，关闭保存后清空，再开启允许不匹配保存", async () => {
    const state = mountEditor();
    await state.load("1");
    state.draft.value!.modelMatched = false;
    expect(saveApi).not.toHaveBeenCalled();
    expect(state.baseline.value!.modelMatched).toBe(true);
    state.draft.value!.modelMatched = true;
    expect(state.draft.value!.mappings).toEqual(fixture().mappings);
    state.draft.value!.modelMatched = false;
    expect(await state.save()).toBe(true);
    expect(saveApi.mock.calls[0]![1].modelMatched).toBe(false);
    expect(state.draft.value!.modelMatched).toBe(false);
    expect(saveApi.mock.calls[0]![1].mappings).toEqual([]);
    expect(state.draft.value!.mappings).toEqual([]);
    state.draft.value!.modelMatched = true;
    expect(await state.save()).toBe(true);
    expect(saveApi.mock.calls[1]![1]).toMatchObject({
      modelMatched: true,
      mappings: [],
    });
  });
  it("切换标签保留修改，取消重进恢复已保存内容且不调用保存", async () => {
    const state = mountEditor();
    await state.load("1");
    state.selectedLabel.value!.name = "未保存";
    state.activeTab.value = "globalLabels";
    state.selectedLabel.value!.name = "全局未保存";
    state.activeTab.value = "labels";
    expect(state.selectedLabel.value!.name).toBe("未保存");
    expect(state.baseline.value!.labels[0]!.name).toBe("车辆");
    await state.load("1");
    expect(state.selectedLabel.value!.name).toBe("车辆");
    expect(saveApi).not.toHaveBeenCalled();
  });
  it("校验未选中的全局标签并定位，不发送无效草稿", async () => {
    const state = mountEditor();
    await state.load("1");
    state.draft.value!.globalLabels[0]!.name = "";
    expect(await state.save()).toBe(false);
    expect(state.activeTab.value).toBe("globalLabels");
    expect(state.selectedLabel.value!.id).toBe("102");
    expect(state.issue.value?.messageKey).toContain("labelName");
    expect(saveApi).not.toHaveBeenCalled();
  });
  it("深复制后独立编辑，删除选中标签清理映射并恢复有效选择", async () => {
    const state = mountEditor();
    await state.load("1");
    state.duplicateLabel("101");
    const copied = state.selectedLabel.value!;
    copied.properties[0]!.defaultValue = 9;
    expect(state.draft.value!.labels[0]!.properties[0]!.defaultValue).toBe(0);
    state.removeLabel("101");
    expect(state.draft.value!.mappings).toEqual([fixture().mappings[1]]);
    state.removeLabel(copied.id);
    expect(state.selectedLabel.value).toBeUndefined();
    expect(state.visibleLabels.value).toEqual([]);
  });
  it("保存失败保留草稿和基线，重试成功采用响应，保存中阻止重复操作", async () => {
    const state = mountEditor();
    await state.load("1");
    state.draft.value!.name = "修改名称";
    saveApi.mockRejectedValueOnce(new Error("后端拒绝"));
    expect(await state.save()).toBe(false);
    expect(state.saveError.value).toBe("后端拒绝");
    expect(message.error).toHaveBeenCalledExactlyOnceWith("后端拒绝");
    expect(state.draft.value!.name).toBe("修改名称");
    expect(state.baseline.value!.name).toBe("原模板");
    const pending = deferred();
    saveApi.mockReturnValueOnce(pending.promise);
    const first = state.save();
    expect(await state.save()).toBe(false);
    state.addLabel();
    state.removeLabel("101");
    expect(state.draft.value!.labels).toHaveLength(1);
    expect(state.visiblePendingLabels.value).toEqual([]);
    expect(saveApi).toHaveBeenCalledTimes(2);
    const submitted = saveApi.mock.calls[1]![1];
    expect(submitted).not.toHaveProperty("description");
    expect(submitted.labels[0]!.properties[0]!.defaultValue).toBe(0);
    pending.resolve({ ...fixture(), name: "响应名称" });
    expect(await first).toBe(true);
    expect(state.baseline.value!.name).toBe("响应名称");
    expect(state.draft.value!.name).toBe("响应名称");
    expect(state.saving.value).toBe(false);
  });
  it("切换路由后旧保存响应不会覆盖新模板", async () => {
    const state = mountEditor();
    await state.load("1");
    const pending = deferred();
    saveApi.mockReturnValueOnce(pending.promise);
    const oldSave = state.save();
    detailApi.mockResolvedValueOnce({
      ...fixture(),
      id: "2",
      name: "新模板",
    });
    await state.load("2");
    pending.resolve({ ...fixture(), name: "迟到的保存" });
    expect(await oldSave).toBe(false);
    expect(state.draft.value!.name).toBe("新模板");
  });
});
