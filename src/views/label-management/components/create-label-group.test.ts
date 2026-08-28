import { describe, expect, it } from "vitest";

import type { LabelTreeNode } from "@/api/label";

import {
  buildCreateLabelInput,
  buildCreateLabelGroupInput,
  buildGroupCascaderOptions,
  buildLabelGroupUpdate,
  buildLabelUpdate,
  NO_PARENT_VALUE,
  resolveLabelGroupPath,
  resolveNodeParentPath,
} from "./create-label-group";

const nodes: LabelTreeNode[] = [
  {
    parentId: 0,
    id: "group-root",
    nodeType: "GROUP",
    nodeName: "根分组",
    nodeDescription: null,
    sortOrder: 1,
    children: [
      {
        parentId: "group-root",
        id: "group-child",
        nodeType: "GROUP",
        nodeName: "子分组",
        nodeDescription: null,
        sortOrder: 1,
        children: [
          {
            parentId: "group-child",
            id: "label-child",
            nodeType: "LABEL",
            nodeName: "标签",
            nodeDescription: null,
            sortOrder: 1,
            children: [],
          },
        ],
      },
    ],
  },
];

describe("create label group helpers", () => {
  it("builds a group-only cascader tree with a no-parent root option", () => {
    const options = buildGroupCascaderOptions(nodes, "无父标签组");

    expect(options).toEqual([
      { label: "无父标签组", value: NO_PARENT_VALUE },
      {
        label: "根分组",
        value: "group-root",
        children: [
          {
            label: "子分组",
            value: "group-child",
            children: [],
          },
        ],
      },
    ]);
  });

  it("creates a group input without code and maps no-parent to null", () => {
    expect(
      buildCreateLabelGroupInput({
        description: "  分组说明  ",
        name: "  新分组  ",
        parentPath: [NO_PARENT_VALUE],
      }),
    ).toEqual({
      description: "分组说明",
      name: "新分组",
      pid: null,
      type: "group",
    });
  });

  it("resolves the selected group or label parent path", () => {
    const mapping = new Map([
      [
        "group-root",
        {
          ...nodes[0],
          key: "group-root",
          path: ["group-root"],
          children: [],
        },
      ],
      [
        "group-child",
        {
          ...nodes[0]!.children[0],
          key: "group-child",
          path: ["group-root", "group-child"],
          children: [],
        },
      ],
      [
        "label-child",
        {
          ...nodes[0]!.children[0]!.children[0],
          key: "label-child",
          path: ["group-root", "group-child", "label-child"],
          children: [],
        },
      ],
      [
        "label-root",
        {
          nodeDescription: null,
          id: "label-root",
          key: "label-root",
          nodeName: "根标签",
          path: ["label-root"],
          parentId: 0,
          nodeType: "LABEL" as const,
          children: [],
        },
      ],
    ]);

    expect(resolveLabelGroupPath("group-child", mapping)).toEqual([
      "group-root",
      "group-child",
    ]);
    expect(resolveLabelGroupPath("label-child", mapping)).toEqual([
      "group-root",
      "group-child",
    ]);
    expect(resolveLabelGroupPath("label-root", mapping)).toEqual([
      NO_PARENT_VALUE,
    ]);
    expect(resolveLabelGroupPath(null, mapping)).toEqual([NO_PARENT_VALUE]);
  });

  it("creates a label input and maps no-parent to null", () => {
    expect(
      buildCreateLabelInput({
        description: "  标签说明  ",
        name: "  结节  ",
        parentPath: [NO_PARENT_VALUE],
      }),
    ).toEqual({
      description: "标签说明",
      name: "结节",
      pid: null,
      type: "label",
    });
  });

  it("resolves an existing node parent path for editing", () => {
    const mapping = new Map([
      [
        "group-root",
        {
          ...nodes[0],
          path: ["group-root"],
        },
      ],
      [
        "group-child",
        {
          ...nodes[0]!.children[0],
          path: ["group-root", "group-child"],
        },
      ],
    ]);

    expect(resolveNodeParentPath(nodes[0]!.children[0], mapping)).toEqual([
      "group-root",
    ]);
    expect(resolveNodeParentPath(nodes[0], mapping)).toEqual([NO_PARENT_VALUE]);
  });

  it("builds trimmed update payloads without changing node type", () => {
    expect(
      buildLabelGroupUpdate({
        description: "  新说明  ",
        name: "  新分组名  ",
        parentPath: ["root-group"],
      }),
    ).toEqual({
      description: "新说明",
      name: "新分组名",
      pid: "root-group",
    });
    expect(
      buildLabelUpdate({
        description: "  新说明  ",
        name: "  新标签名  ",
        parentPath: ["root-group"],
      }),
    ).toEqual({
      description: "新说明",
      name: "新标签名",
      pid: "root-group",
    });
  });
});
