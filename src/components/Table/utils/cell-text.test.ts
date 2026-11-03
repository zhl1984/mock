import { Comment, Fragment, createTextVNode, h } from "vue";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { resolveCellText } from "./cell-text";

describe("表格空值展示", () => {
  it.each([null, undefined, "", "  "])("空内容 %# 使用统一占位文本", (value) =>
    expect(resolveCellText(value)).toBe(DEFAULT_EMPTY_TEXT),
  );

  it.each([[""], [null], [undefined], ["  "]])(
    "Antdv 回退生成的纯空值数组 %# 使用占位文本",
    (value) => expect(resolveCellText(value)).toBe(DEFAULT_EMPTY_TEXT),
  );

  it.each([
    0,
    false,
    {},
    ["", h("span")],
    [null, "有效内容"],
    h(Comment),
    createTextVNode(""),
    [h(Comment)],
    [createTextVNode("")],
    h(Fragment, [h(Comment)]),
    "正常内容",
    [createTextVNode("0")],
    h("span"),
    h("button", "编辑"),
  ])("保留有效值或自定义节点 %#", (value) =>
    expect(resolveCellText(value)).toBe(value),
  );
});
