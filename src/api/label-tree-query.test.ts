import { describe, expect, it } from "vitest";
import {
  createLabelTreeNodeApi,
  deleteLabelTreeNodeApi,
  getLabelTreeNodeListApi,
  updateLabelTreeNodeApi,
} from "./label";

describe("本地标签树", () => {
  it("查询独立树，阻止循环父子关系", async () => {
    const parent = await createLabelTreeNodeApi({
      parentId: 0,
      nodeName: "父级",
      nodeType: "GROUP",
    });
    const child = await createLabelTreeNodeApi({
      parentId: parent.id,
      nodeName: "子级",
      nodeType: "GROUP",
    });
    const snapshot = await getLabelTreeNodeListApi();
    snapshot.find((node) => node.id === parent.id)!.children[0]!.nodeName =
      "未保存";
    expect(
      (await getLabelTreeNodeListApi()).find((node) => node.id === parent.id)
        ?.children,
    ).toMatchObject([{ id: child.id, nodeName: "子级" }]);
    await expect(
      updateLabelTreeNodeApi(parent.id, {
        parentId: child.id,
        nodeName: "循环",
        nodeType: "GROUP",
      }),
    ).rejects.toThrow();
    await deleteLabelTreeNodeApi(parent.id);
    expect(
      (await getLabelTreeNodeListApi()).some((node) => node.id === parent.id),
    ).toBe(false);
  });
});
