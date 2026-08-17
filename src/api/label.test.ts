import { beforeEach, describe, expect, it, vi } from "vitest";

import { flatToTree } from "@/utils/tree";

beforeEach(() => {
  vi.resetModules();
});

/** 每个测试重新加载模块，避免可变 mock 数据在用例之间相互污染。 */
async function loadLabelApi() {
  return import("@/api/label");
}

describe("label tree node mock API", () => {
  it("returns deep-cloned flat nodes that can be converted into a tree", async () => {
    const { getLabelTreeNodeListApi } = await loadLabelApi();
    const firstResult = await getLabelTreeNodeListApi();
    const label = firstResult.find((node) => node.type === "label");
    const group = firstResult.find((node) => node.type === "group");

    expect(flatToTree(firstResult, "id", "pid").length).toBeGreaterThan(0);
    expect(label).not.toHaveProperty("props");
    expect(group).not.toHaveProperty("code");

    if (!label) {
      throw new Error("Expected mock label node");
    }

    label.name = "changed outside API";

    const secondResult = await getLabelTreeNodeListApi();
    const sameLabel = secondResult.find((node) => node.id === label.id);

    expect(sameLabel?.name).not.toBe("changed outside API");
    expect(sameLabel).not.toHaveProperty("tools");
  });

  it("creates labels without a color field", async () => {
    const { createLabelTreeNodeApi } = await loadLabelApi();
    const created = await createLabelTreeNodeApi({
      pid: null,
      type: "label",
      name: "无颜色标签",
      code: "DEFAULT_COLOR_LABEL",
      description: "验证标签不包含颜色字段",
    });

    expect(created).not.toHaveProperty("color");
    expect(created).not.toHaveProperty("tools");
  });

  it("creates a group without requiring label-only fields", async () => {
    const { createLabelTreeNodeApi } = await loadLabelApi();
    const created = await createLabelTreeNodeApi({
      pid: null,
      type: "group",
      name: "测试分组",
      description: "仅包含分组字段",
    });

    expect(created).toMatchObject({ type: "group", name: "测试分组" });
    expect(created).not.toHaveProperty("code");
    expect(created).not.toHaveProperty("color");
    expect(created).not.toHaveProperty("tools");
    expect(created).not.toHaveProperty("props");
  });

  it("updates editable fields while preserving id and type", async () => {
    const { createLabelTreeNodeApi, updateLabelTreeNodeApi } =
      await loadLabelApi();
    const created = await createLabelTreeNodeApi({
      pid: null,
      type: "label",
      name: "更新前",
      code: "BEFORE_UPDATE",
      description: "更新前描述",
    });
    const updated = await updateLabelTreeNodeApi(created.id, {
      name: "更新后",
      code: "AFTER_UPDATE",
    });

    expect(updated).toMatchObject({
      id: created.id,
      type: "label",
      name: "更新后",
      code: "AFTER_UPDATE",
    });
  });

  it("deletes labels and empty groups", async () => {
    const {
      createLabelTreeNodeApi,
      deleteLabelTreeNodeApi,
      getLabelTreeNodeListApi,
    } = await loadLabelApi();
    const label = await createLabelTreeNodeApi({
      pid: null,
      type: "label",
      name: "待删除标签",
      code: "DELETE_LABEL",
      description: "",
    });
    const group = await createLabelTreeNodeApi({
      pid: null,
      type: "group",
      name: "待删除空分组",
      description: "",
    });

    await deleteLabelTreeNodeApi(label.id);
    await deleteLabelTreeNodeApi(group.id);

    const nodes = await getLabelTreeNodeListApi();
    expect(nodes.some((node) => node.id === label.id)).toBe(false);
    expect(nodes.some((node) => node.id === group.id)).toBe(false);
  });

  it("cascades deletion through a group-only subtree", async () => {
    const {
      createLabelTreeNodeApi,
      deleteLabelTreeNodeApi,
      getLabelTreeNodeListApi,
    } = await loadLabelApi();
    const root = await createLabelTreeNodeApi({
      pid: null,
      type: "group",
      name: "待删除根分组",
      description: "",
    });
    const child = await createLabelTreeNodeApi({
      pid: root.id,
      type: "group",
      name: "待删除子分组",
      description: "",
    });

    await deleteLabelTreeNodeApi(root.id);

    const nodes = await getLabelTreeNodeListApi();
    expect(nodes.some((node) => node.id === root.id)).toBe(false);
    expect(nodes.some((node) => node.id === child.id)).toBe(false);
  });

  it("rejects deletion when a group subtree contains a label", async () => {
    const { createLabelTreeNodeApi, deleteLabelTreeNodeApi } =
      await loadLabelApi();
    const root = await createLabelTreeNodeApi({
      pid: null,
      type: "group",
      name: "包含标签的根分组",
      description: "",
    });
    const child = await createLabelTreeNodeApi({
      pid: root.id,
      type: "group",
      name: "包含标签的子分组",
      description: "",
    });
    await createLabelTreeNodeApi({
      pid: child.id,
      type: "label",
      name: "后代标签",
      code: "CHILD_LABEL",
      description: "",
    });

    await expect(deleteLabelTreeNodeApi(root.id)).rejects.toThrow(
      `Label group contains labels: ${String(root.id)}`,
    );
  });

  it("throws explicit errors for missing update and delete targets", async () => {
    const { deleteLabelTreeNodeApi, updateLabelTreeNodeApi } =
      await loadLabelApi();

    await expect(
      updateLabelTreeNodeApi("missing", { name: "不存在" }),
    ).rejects.toThrow("Label tree node not found: missing");
    await expect(deleteLabelTreeNodeApi("missing")).rejects.toThrow(
      "Label tree node not found: missing",
    );
  });
});

describe("label property mock API", () => {
  it("keeps properties separate from tree nodes and queries only the target label", async () => {
    const { getLabelPropertyListApi, getLabelTreeNodeListApi } =
      await loadLabelApi();
    const nodes = await getLabelTreeNodeListApi();
    const properties = await getLabelPropertyListApi(1);

    expect(nodes.find((node) => node.id === 1)).not.toHaveProperty("props");
    expect(properties.length).toBeGreaterThan(0);
    expect(properties.every((property) => property.labelId === 1)).toBe(true);
    expect(await getLabelPropertyListApi(2)).toEqual([]);
  });

  it("returns deep-cloned properties including nested enum options", async () => {
    const { getLabelPropertyListApi } = await loadLabelApi();
    const firstResult = await getLabelPropertyListApi(1);
    const enumProperty = firstResult.find(
      (property) => property.type === "enum",
    );

    if (!enumProperty?.options?.[0]) {
      throw new Error("Expected mock enum property options");
    }

    enumProperty.name = "changed outside API";
    enumProperty.options[0].label = "changed option";

    const secondResult = await getLabelPropertyListApi(1);
    const sameProperty = secondResult.find(
      (property) => property.id === enumProperty.id,
    );

    expect(sameProperty?.name).not.toBe("changed outside API");
    expect(sameProperty?.options?.[0].label).not.toBe("changed option");
  });

  it("creates properties with generated IDs and normalized enum options", async () => {
    const { createLabelPropertyApi } = await loadLabelApi();
    const created = await createLabelPropertyApi({
      labelId: 2,
      name: "风险等级",
      description: "枚举选项规范化测试",
      type: "enum",
      defaultValue: "medium",
      readonly: false,
      required: true,
      min: 1,
      max: 5,
      unit: "级",
      options: [
        { value: 1 },
        { label: "中风险" },
        { value: "high", label: "高风险", description: "显式选项" },
        {},
      ],
      optionsMultiple: false,
    });

    expect(created.id).toBeTruthy();
    expect(created.options).toEqual([
      { value: 1, label: "1" },
      { value: "中风险", label: "中风险" },
      { value: "high", label: "高风险", description: "显式选项" },
    ]);
    expect(created).not.toHaveProperty("min");
    expect(created).not.toHaveProperty("max");
    expect(created).not.toHaveProperty("unit");
  });

  it("preserves labelId while switching types and clearing irrelevant fields", async () => {
    const { createLabelPropertyApi, updateLabelPropertyApi } =
      await loadLabelApi();
    const created = await createLabelPropertyApi({
      labelId: 2,
      name: "尺寸",
      type: "number",
      defaultValue: 1,
      readonly: false,
      required: false,
      min: 0,
      max: 10,
      unit: "mm",
      options: [{ value: "unused", label: "无效选项" }],
      optionsMultiple: true,
    });

    expect(created).toMatchObject({ min: 0, max: 10, unit: "mm" });
    expect(created).not.toHaveProperty("options");
    expect(created).not.toHaveProperty("optionsMultiple");

    const enumUpdated = await updateLabelPropertyApi(created.id, {
      type: "enum",
      defaultValue: ["small"],
      min: 2,
      max: 8,
      unit: "cm",
      options: [{ value: "small" }],
      optionsMultiple: true,
    });

    expect(enumUpdated).toMatchObject({
      id: created.id,
      labelId: created.labelId,
      type: "enum",
      options: [{ value: "small", label: "small" }],
      optionsMultiple: true,
    });
    expect(enumUpdated).not.toHaveProperty("min");
    expect(enumUpdated).not.toHaveProperty("max");
    expect(enumUpdated).not.toHaveProperty("unit");

    const textUpdated = await updateLabelPropertyApi(created.id, {
      type: "text",
      defaultValue: "自由文本",
      min: 1,
      options: [{ label: "unused" }],
      optionsMultiple: false,
    });

    expect(textUpdated).toMatchObject({
      id: created.id,
      labelId: created.labelId,
      type: "text",
    });
    expect(textUpdated).not.toHaveProperty("min");
    expect(textUpdated).not.toHaveProperty("max");
    expect(textUpdated).not.toHaveProperty("unit");
    expect(textUpdated).not.toHaveProperty("options");
    expect(textUpdated).not.toHaveProperty("optionsMultiple");
  });

  it("normalizes json properties to required-only fields", async () => {
    const { createLabelPropertyApi } = await loadLabelApi();
    const created = await createLabelPropertyApi({
      labelId: 2,
      name: "原始数据",
      type: "json",
      defaultValue: { ignored: true },
      unit: "mm",
      min: 1,
      max: 2,
      options: [{ label: "unused" }],
      optionsMultiple: true,
      readonly: true,
      required: true,
    });

    expect(created).toMatchObject({
      name: "原始数据",
      type: "json",
      defaultValue: null,
      required: true,
    });
    expect(created).not.toHaveProperty("unit");
    expect(created).not.toHaveProperty("min");
    expect(created).not.toHaveProperty("options");
    expect(created).not.toHaveProperty("readonly");
  });

  it("deletes properties directly", async () => {
    const {
      createLabelPropertyApi,
      deleteLabelPropertyApi,
      getLabelPropertyListApi,
    } = await loadLabelApi();
    const created = await createLabelPropertyApi({
      labelId: 2,
      name: "是否可见",
      type: "boolean",
      defaultValue: true,
      readonly: false,
      required: false,
    });

    await deleteLabelPropertyApi(created.id);

    expect(await getLabelPropertyListApi(2)).toEqual([]);
  });

  it("cascades property deletion when deleting a label node", async () => {
    const {
      deleteLabelTreeNodeApi,
      getLabelPropertyListApi,
      getLabelTreeNodeListApi,
    } = await loadLabelApi();

    expect((await getLabelPropertyListApi(1)).length).toBeGreaterThan(0);

    await deleteLabelTreeNodeApi(1);

    expect(await getLabelPropertyListApi(1)).toEqual([]);
    expect(
      (await getLabelTreeNodeListApi()).some((node) => node.id === 1),
    ).toBe(false);
  });

  it("throws explicit errors for missing property update and delete targets", async () => {
    const { deleteLabelPropertyApi, updateLabelPropertyApi } =
      await loadLabelApi();

    await expect(
      updateLabelPropertyApi("missing", { name: "不存在" }),
    ).rejects.toThrow("Label property not found: missing");
    await expect(deleteLabelPropertyApi("missing")).rejects.toThrow(
      "Label property not found: missing",
    );
  });
});
