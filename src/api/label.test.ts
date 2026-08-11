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
    expect(label?.props?.length).toBeGreaterThan(0);
    expect(group).not.toHaveProperty("code");

    if (!label?.props) {
      throw new Error("Expected mock label properties");
    }

    label.name = "changed outside API";
    label.tools?.push("changed-tool");
    label.props[0].options.push("changed-option");

    const secondResult = await getLabelTreeNodeListApi();
    const sameLabel = secondResult.find((node) => node.id === label.id);

    expect(sameLabel?.name).not.toBe("changed outside API");
    expect(sameLabel?.tools).not.toContain("changed-tool");
    expect(sameLabel?.props?.[0].options).not.toContain("changed-option");
  });

  it("creates labels without a color field", async () => {
    const { createLabelTreeNodeApi } = await loadLabelApi();
    const created = await createLabelTreeNodeApi({
      pid: null,
      type: "label",
      name: "无颜色标签",
      code: "DEFAULT_COLOR_LABEL",
      description: "验证标签不包含颜色字段",
      tools: [],
      props: [],
    });

    expect(created).not.toHaveProperty("color");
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
