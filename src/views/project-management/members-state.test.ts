import { describe, expect, it } from "vitest";
import { buildMemberTree } from "@/stores/member";
import { toMemberSelectTree } from "./members-state";

describe("新版项目成员选择树", () => {
  it("隐藏空组，分组和成员同 ID 时仍保持独立选择 key", () => {
    // 使用真实 Store 建树输出，防止清理旧成员流程后误删新版树适配规则。
    const tree = buildMemberTree(
      [
        {
          id: 1,
          userName: "成员",
          loginName: "member",
          email: "",
          phone: "",
          roleId: 3,
          roleCode: "",
          roleName: "",
          workGroupId: 1,
          workGroupName: "组",
        },
      ],
      [
        {
          id: 1,
          groupName: "组",
          description: "",
          groupType: "ANNOTATION",
          memberCount: 1,
          members: [],
        },
        {
          id: 2,
          groupName: "空组",
          description: "",
          groupType: "ANNOTATION",
          memberCount: 0,
          members: [],
        },
      ],
    );
    expect(toMemberSelectTree(tree)).toEqual([
      {
        key: "group-1",
        title: "组",
        selectable: false,
        children: [{ key: 1, title: "成员" }],
      },
    ]);
    // 页面适配不能修改共享树，空组仍应保留在原始 Store 数据中。
    expect(tree).toHaveLength(2);
    expect(tree[0]?.key).toBe(1);
  });
});
