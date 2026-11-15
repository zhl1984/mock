import type { MemberTreeNode } from "@/stores/member";

export interface MemberSelectTreeNode {
  children?: MemberSelectTreeNode[];
  disableCheckbox?: boolean;
  key: number | string;
  selectable?: boolean;
  title: string;
}

/**
 * 仅在页面隐藏空组；带命名空间的组 key 不会与数字成员 ID 冲突。
 * 保留源树顺序和成员数值 ID，不修改 Store 中的节点。
 * 分组只能展开，不作为团队成员提交。
 */
export function toMemberSelectTree(
  nodes: readonly MemberTreeNode[],
): MemberSelectTreeNode[] {
  return nodes.flatMap((node): MemberSelectTreeNode[] => {
    if (node.nodeType === "member")
      return [{ key: node.key, title: node.label }];
    const children = toMemberSelectTree(node.children);
    return children.length
      ? [
          {
            key: `group-${node.key}`,
            title: node.label,
            selectable: false,
            children,
          },
        ]
      : [];
  });
}
