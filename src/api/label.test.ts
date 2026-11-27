import { describe, expect, it } from "vitest";
import {
  createLabelPropertyApi,
  createLabelTreeNodeApi,
  deleteLabelPropertyApi,
  deleteLabelTreeNodeApi,
  getLabelDetailApi,
  saveLabelPropertyToolBindingsApi,
  updateLabelPropertyApi,
} from "./label";

describe("标签本地管理", () => {
  it("创建标签，保存属性工具绑定，删除后详情不可访问", async () => {
    const node = await createLabelTreeNodeApi({
      parentId: 0,
      nodeType: "LABEL",
      nodeName: "演示树节点",
    });
    const input = {
      attributeName: "置信度",
      config: {
        valueType: "NUMBER" as const,
        defaultValue: 0,
        readOnly: false,
        required: true,
        constraint: { min: 0, max: 100 },
      },
    };
    const detail = await createLabelPropertyApi(node.id, input);
    const attribute = detail.attributes[0]!;
    expect(attribute).toMatchObject(input);
    const bindings = [
      {
        toolId: 2,
        toolCode: "cuboid",
        toolName: "立体框",
        toolPropertyCode: "length",
        toolPropertyName: "长度",
        toolPropertyType: "number",
      },
    ];
    await saveLabelPropertyToolBindingsApi(node.id, attribute.id, bindings);
    const updated = await updateLabelPropertyApi(node.id, attribute.id, {
      ...input,
      attributeName: "长度",
    });
    expect(updated.attributes[0]).toMatchObject({
      id: attribute.id,
      attributeName: "长度",
      toolBindings: bindings,
    });
    await deleteLabelPropertyApi(node.id, attribute.id);
    expect((await getLabelDetailApi(node.id)).attributes).toEqual([]);
    await deleteLabelTreeNodeApi(node.id);
    await expect(getLabelDetailApi(node.id)).rejects.toThrow();
  });
});
