import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { beforeEach, describe, expect, it } from "vitest";
import { createProjectDesign } from "@/api/project-design";
import embodiedTemplateFixture from "@/mock/fixtures/label-template-editor-0008-6e5eb3a2.json";
import { normalizeEpisodeTemplate } from "./template";
import { validateEpisodeTemplate } from "./template-values";
import { embodiedProjectDesignSeed } from "@/api/project-design-seed";
import { loadEmbodiedTemplate, type WorkbenchTemplate } from "./template";
import {
  loadEmbodiedEpisode,
  saveEmbodiedEpisode,
  submitEmbodiedEpisode,
} from "./index";
import { embodiedEpisodeMock } from "./seed";
import { isEpisodeSnapshot } from "./storage-validation";
import type { WorkbenchContext } from "./types";
import { createAnnotatedTestEpisode } from "@/test/embodied-episode";

let context: WorkbenchContext;
let template: WorkbenchTemplate;
/** 建立独立模板，测试不读取或修改用户的试标文件。 */
beforeEach(async () => {
  const project = await createProjectDesign({
    ...embodiedProjectDesignSeed,
    labelTemplate: { id: "0099", name: "绑定模板", modelMatch: "no" },
  });
  context = {
    projectId: project.projectCode,
    taskId: "project-task-1",
    itemId: "project-sample-1",
  };
  template = {
    name: "绑定模板",
    labels: [
      {
        id: "configured-product",
        displayName: "商品",
        exportName: "product",
        color: "#1677ff",
        tool: "rectangle",
        attributes: [
          {
            id: "count",
            displayName: "数量",
            exportName: "count",
            type: "number",
            defaultValue: 0,
            unit: "",
            readonly: false,
            required: false,
            optionsMultiple: false,
            children: [],
          },
          {
            id: "note",
            displayName: "备注",
            exportName: "note",
            type: "text",
            unit: "",
            readonly: false,
            required: false,
            optionsMultiple: false,
            children: [],
          },
        ],
        keypointAttributes: [],
        constraintMode: "range",
        constraints: {
          length: ["", ""],
          width: ["", ""],
          area: ["", ""],
          points: ["", ""],
        },
      },
    ],
    globalLabels: [],
    modelMatchingEnabled: false,
    modelLabelMatches: [],
  };
  await writeTestMockRecord("label-template-mocks", [
    { id: "0099", name: "绑定模板" },
  ]);
  await writeTestMockRecord("label-template-editor:0099", template);
});

describe("项目模板加载与兼容", () => {
  it("0008按动作ID同步名称及属性，改名不丢答案并按最新配置校验", () => {
    const schema = structuredClone(
      embodiedTemplateFixture,
    ) as WorkbenchTemplate;
    const snapshot = {
      episode: structuredClone(embodiedEpisodeMock),
      savedAt: null,
    };
    const loaded = normalizeEpisodeTemplate(snapshot, schema);
    expect(loaded.episode.actions[0]).toMatchObject({
      labelId: "action-locate",
      attributes: {
        "action-locate-actor": "both",
        "action-locate-result": "located",
      },
    });
    const first = schema.labels.find((label) => label.id === "action-locate")!;
    first.displayName = "视觉定位";
    first.attributes.push({
      ...first.attributes[0]!,
      id: "new-required",
      displayName: "新增必填",
      type: "text",
      children: [],
      required: true,
    });
    const renamed = normalizeEpisodeTemplate(loaded, schema);
    expect(renamed.episode.actions[0]?.label).toBe("视觉定位");
    expect(renamed.episode.actions[0]?.attributes).toEqual(
      loaded.episode.actions[0]?.attributes,
    );
    expect(validateEpisodeTemplate(renamed.episode, schema)).toContainEqual(
      expect.objectContaining({
        actionId: renamed.episode.actions[0]!.id,
        field: "attribute:new-required",
      }),
    );
  });

  it("0008重开读取最新模板，旧动作绑定迁移后改名仍能回显", async () => {
    const schema = structuredClone(
      embodiedTemplateFixture,
    ) as WorkbenchTemplate;
    await writeTestMockRecord("label-template-editor:0099", schema);
    const raw = {
      episode: structuredClone(embodiedEpisodeMock),
      savedAt: "2026-10-28T01:00:00.000Z",
    };
    const key = `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`;
    await writeTestMockRecord(key, raw);
    const first = await loadEmbodiedEpisode(context);
    expect(first.savedAt).toBe(raw.savedAt);
    const stored = (await readTestMockRecord(key)) as typeof first;
    expect(stored.episode.actions[0]?.labelId).toBe("action-locate");
    schema.labels.find((label) => label.id === "action-locate")!.displayName =
      "新定位动作";
    await writeTestMockRecord("label-template-editor:0099", schema);
    const reopened = await loadEmbodiedEpisode(context);
    expect(reopened.episode.actions[0]).toMatchObject({
      label: "新定位动作",
      labelId: "action-locate",
    });
    expect(reopened.savedAt).toBe(raw.savedAt);
    expect(reopened.episode.targets[0]?.keyframes).toEqual(
      raw.episode.targets[0]?.keyframes,
    );
  });

  it("0008必填答案补齐后可提交锁定，非法枚举不能绕过校验", async () => {
    const schema = structuredClone(
      embodiedTemplateFixture,
    ) as WorkbenchTemplate;
    await writeTestMockRecord("label-template-editor:0099", schema);
    const snapshot = await createAnnotatedTestEpisode(context);
    for (const action of snapshot.episode.actions) {
      const label = schema.labels.find((item) => item.id === action.labelId)!;
      for (const attribute of label.attributes) {
        if (!attribute.required) continue;
        action.attributes ??= {};
        if (attribute.type === "enum")
          action.attributes[attribute.id] = attribute.children[0]!.value;
        else if (attribute.type === "text")
          action.attributes[attribute.id] = "人工确认标注";
      }
      action.status = "已完成";
      action.issues = action.issues.map((issue) => ({
        ...issue,
        resolved: true,
      }));
    }
    for (const label of schema.globalLabels) {
      snapshot.episode.globalAttributes ??= {};
      const values = (snapshot.episode.globalAttributes[label.id] ??= {});
      for (const attribute of label.attributes)
        if (attribute.required)
          values[attribute.id] =
            attribute.type === "enum"
              ? attribute.children[0]!.value
              : "整段任务确认";
    }
    snapshot.episode.actions[0]!.attributes!["action-locate-actor"] = "invalid";
    await expect(submitEmbodiedEpisode(context, snapshot)).rejects.toThrow();
    snapshot.episode.actions[0]!.attributes!["action-locate-actor"] = "left";
    const saved = await submitEmbodiedEpisode(context, snapshot);
    expect(saved.episode.qualityState).toBe("质检中");
    await expect(saveEmbodiedEpisode(context, saved)).rejects.toThrow();
  });
  it("按实际项目绑定读取保存模板，空标签有效且返回独立副本", async () => {
    expect(await loadEmbodiedTemplate(context)).toEqual(template);
    template.labels = [];
    await writeTestMockRecord("label-template-editor:0099", template);
    expect((await loadEmbodiedTemplate(context)).labels).toEqual([]);
  });
  it("按绑定ID读取最新名称，同名模板及其他损坏记录不干扰加载", async () => {
    await writeTestMockRecord(
      `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`,
      await createAnnotatedTestEpisode(context),
    );
    template.name = "具身智能标签模板";
    await writeTestMockRecord("label-template-editor:0099", template);
    await writeTestMockRecord("label-template-mocks", [
      { id: "0099", name: "绑定模板" },
      { id: "duplicate", name: "绑定模板" },
    ]);
    await writeTestMockRecord("label-template-editor:duplicate", {
      invalid: true,
    });
    expect(await loadEmbodiedTemplate(context)).toEqual(template);
    expect(
      (await loadEmbodiedEpisode(context)).episode.targets[0]?.labelId,
    ).toBe("configured-product");
  });
  it("缺失绑定、缺失模板或损坏嵌套数据明确失败", async () => {
    await expect(
      loadEmbodiedTemplate({ ...context, projectId: "missing" }),
    ).rejects.toThrow();
    // 同名其他模板不能替代已绑定但缺失的ID。
    const project = await createProjectDesign({
      ...embodiedProjectDesignSeed,
      labelTemplate: { id: "absent", name: "绑定模板", modelMatch: "no" },
    });
    await expect(
      loadEmbodiedTemplate({ ...context, projectId: project.projectCode }),
    ).rejects.toThrow();
    await writeTestMockRecord("label-template-editor:0099", {
      ...template,
      labels: [{ ...template.labels[0], attributes: null }],
    });
    await expect(loadEmbodiedTemplate(context)).rejects.toThrow();
  });
  it("加载旧快照映射包装商品并仅补配置默认值，不写回用户记录", async () => {
    const snapshot = {
      episode: structuredClone(embodiedEpisodeMock),
      savedAt: "2026-10-20T00:00:00.000Z",
    };
    snapshot.episode.targets[0]!.name = "用户目标";
    const key = `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`;
    await writeTestMockRecord(key, snapshot);
    const loaded = await loadEmbodiedEpisode(context);
    expect(loaded.episode.targets[0]).toMatchObject({
      labelId: "configured-product",
      category: "商品",
      attributes: { count: 0 },
      name: "用户目标",
      keyframes: snapshot.episode.targets[0]!.keyframes,
    });
    expect(loaded.savedAt).toBe(snapshot.savedAt);
    expect(await readTestMockRecord(key)).toEqual(snapshot);
    loaded.episode.targets[0]!.attributes = { count: 7, note: "用户输入" };
    loaded.episode.taskOutcome = "已完成";
    loaded.episode.taskNote = "用户备注";
    await saveEmbodiedEpisode(context, loaded);
    expect((await loadEmbodiedEpisode(context)).episode).toMatchObject({
      taskOutcome: "已完成",
      taskNote: "用户备注",
      targets: [{ attributes: { count: 7, note: "用户输入" } }],
    });
  });
  it("旧类别只在模板配置商品时映射，不将未知 labelId 变成别的标签", async () => {
    template.labels[0]!.displayName = "自定义类别";
    await writeTestMockRecord("label-template-editor:0099", template);
    expect(
      (await createAnnotatedTestEpisode(context)).episode.targets[0],
    ).toMatchObject({ category: "包装商品" });
    const snapshot = {
      episode: structuredClone(embodiedEpisodeMock),
      savedAt: null,
    };
    snapshot.episode.targets[0]!.labelId = "deleted";
    await saveEmbodiedEpisode(context, snapshot);
    expect(
      (await loadEmbodiedEpisode(context)).episode.targets[0]!.labelId,
    ).toBe("deleted");
  });
  it("全局默认值只补缺失答案，目标属性显式空值不被默认值覆盖", async () => {
    template.globalLabels = [
      { ...structuredClone(template.labels[0]!), id: "scene" },
    ];
    await writeTestMockRecord("label-template-editor:0099", template);
    const snapshot = await createAnnotatedTestEpisode(context);
    expect(snapshot.episode.globalAttributes).toEqual({ scene: { count: 0 } });
    snapshot.episode.globalAttributes = {
      scene: { count: 5, note: "用户环境" },
    };
    snapshot.episode.targets[0]!.attributes = { count: null, note: "" };
    await saveEmbodiedEpisode(context, snapshot);
    const loaded = await loadEmbodiedEpisode(context);
    expect(loaded.episode.globalAttributes).toEqual({
      scene: { count: 5, note: "用户环境" },
    });
    expect(loaded.episode.targets[0]!.attributes).toEqual({
      count: null,
      note: "",
    });
  });
  it("旧提交入口也阻止缺失模板必填值，修复后使用原保存入口落盘锁定", async () => {
    const snapshot = await createAnnotatedTestEpisode(context);
    snapshot.episode.actions.forEach((action) => {
      action.description ||= "动作描述";
      action.result = "成功";
      action.issues = [];
    });
    template.labels[0]!.attributes[1]!.required = true;
    await writeTestMockRecord("label-template-editor:0099", template);
    await expect(submitEmbodiedEpisode(context, snapshot)).rejects.toThrow();
    expect(
      await readTestMockRecord(
        `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`,
      ),
    ).toBeUndefined();
    snapshot.episode.targets[0]!.attributes = { count: 0, note: "已填" };
    const submitted = await submitEmbodiedEpisode(context, snapshot);
    expect(submitted.episode.qualityState).toBe("质检中");
    expect((await loadEmbodiedEpisode(context)).savedAt).toBe(
      submitted.savedAt,
    );
    await expect(saveEmbodiedEpisode(context, submitted)).rejects.toThrow();
  });
  it("可选新增字段校验递归 JSON 和导航字段，旧快照仍有效", () => {
    const snapshot = {
      episode: structuredClone(embodiedEpisodeMock),
      savedAt: null,
    };
    expect(isEpisodeSnapshot(snapshot)).toBe(true);
    const valid = {
      ...snapshot,
      episode: {
        ...snapshot.episode,
        globalAttributes: { scene: { value: { nested: [false, 0, null] } } },
        taskOutcome: "已完成",
        taskNote: "备注",
      },
    };
    expect(isEpisodeSnapshot(valid)).toBe(true);
    expect(
      isEpisodeSnapshot({
        ...valid,
        episode: { ...valid.episode, taskOutcome: "invalid" },
      }),
    ).toBe(false);
    expect(
      isEpisodeSnapshot({
        ...valid,
        episode: {
          ...valid.episode,
          globalAttributes: { scene: { value: Infinity } },
        },
      }),
    ).toBe(false);
    snapshot.episode.actions[0]!.issues[0] = {
      id: "navigation",
      level: "error",
      type: "目标框",
      message: "检查",
      resolved: false,
      actionId: "action",
      targetId: "target",
      field: "note",
    };
    expect(isEpisodeSnapshot(snapshot)).toBe(true);
    expect(
      isEpisodeSnapshot({
        ...snapshot,
        episode: {
          ...snapshot.episode,
          actions: [
            {
              ...snapshot.episode.actions[0],
              issues: [
                { ...snapshot.episode.actions[0]!.issues[0], actionId: 7 },
              ],
            },
          ],
        },
      }),
    ).toBe(false);
    expect(
      isEpisodeSnapshot({
        ...snapshot,
        episode: {
          ...snapshot.episode,
          targets: [{ ...snapshot.episode.targets[0], labelId: 7 }],
        },
      }),
    ).toBe(false);
    expect(
      isEpisodeSnapshot({
        ...snapshot,
        episode: {
          ...snapshot.episode,
          targets: [{ ...snapshot.episode.targets[0], attributes: [] }],
        },
      }),
    ).toBe(false);
  });
});
