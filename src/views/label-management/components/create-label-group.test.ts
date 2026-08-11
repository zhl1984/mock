import { describe, expect, it } from "vitest";

import type { LabelTreeNode } from "@/api/label";
import { flatToTree } from "@/utils/tree";

import {
  buildCreateLabelInput,
  buildCreateLabelGroupInput,
  buildGroupCascaderOptions,
  NO_PARENT_VALUE,
  resolveLabelGroupPath,
} from "./create-label-group";

const nodes: LabelTreeNode[] = [
  {
    pid: null,
    id: "group-root",
    type: "group",
    name: "根分组",
    description: "",
  },
  {
    pid: "group-root",
    id: "group-child",
    type: "group",
    name: "子分组",
    description: "",
  },
  {
    pid: "group-child",
    id: "label-child",
    type: "label",
    name: "标签",
    code: "LABEL_CHILD",
    description: "",
  },
];

describe("create label group helpers", () => {
  it("builds a group-only cascader tree with a no-parent root option", () => {
    const options = buildGroupCascaderOptions(
      flatToTree(nodes, "id", "pid"),
      "无父标签组",
    );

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
          ...nodes[1],
          key: "group-child",
          path: ["group-root", "group-child"],
          children: [],
        },
      ],
      [
        "label-child",
        {
          ...nodes[2],
          key: "label-child",
          path: ["group-root", "group-child", "label-child"],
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
    expect(resolveLabelGroupPath(null, mapping)).toEqual([NO_PARENT_VALUE]);
  });

  it("creates a label input with code and maps no-parent to null", () => {
    expect(
      buildCreateLabelInput({
        code: "  ct_nodule  ",
        description: "  标签说明  ",
        name: "  结节  ",
        parentPath: [NO_PARENT_VALUE],
      }),
    ).toEqual({
      code: "ct_nodule",
      description: "标签说明",
      name: "结节",
      pid: null,
      type: "label",
    });
  });
});
