import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  LABEL_TEMPLATE_STORAGE_KEY,
  copyLabelTemplateMock,
  createLabelTemplateMock,
  deleteLabelTemplateMock,
  getLabelTemplateMocks,
  updateLabelTemplateMock,
} from "./mock-data";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

const input = {
  name: "保存测试模版",
  category: "image" as const,
  dataType: "image-2d",
  description: "本地数据",
};

describe("label template mock persistence", () => {
  it("新增编辑复制和删除在会话结束后仍生效", () => {
    const created = createLabelTemplateMock(input);
    const copied = copyLabelTemplateMock(created.id)!;
    updateLabelTemplateMock(created.id, { name: "修改后的名称" });
    deleteLabelTemplateMock(copied.id);
    sessionStorage.clear();
    expect(
      getLabelTemplateMocks().find((item) => item.id === created.id)?.name,
    ).toBe("修改后的名称");
    expect(getLabelTemplateMocks().some((item) => item.id === copied.id)).toBe(
      false,
    );
  });

  it("保留空集合并迁移旧会话数据", () => {
    sessionStorage.setItem(LABEL_TEMPLATE_STORAGE_KEY, "[]");
    expect(getLabelTemplateMocks()).toEqual([]);
    sessionStorage.clear();
    expect(getLabelTemplateMocks()).toEqual([]);
  });

  it("删除的 ID 不分配给新模版", () => {
    deleteLabelTemplateMock("0006");
    expect(createLabelTemplateMock(input).id).not.toBe("0006");
    const removed = createLabelTemplateMock(input);
    deleteLabelTemplateMock(removed.id);
    const created = createLabelTemplateMock(input);
    expect(created.id).not.toBe(removed.id);
  });

  it("写入失败不修改已有数据", () => {
    const before = getLabelTemplateMocks();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    expect(() => createLabelTemplateMock(input)).toThrow();
    expect(getLabelTemplateMocks()).toEqual(before);
  });

  it("损坏的持久化记录报错并保留原值", () => {
    localStorage.setItem(LABEL_TEMPLATE_STORAGE_KEY, "{}");
    expect(() => getLabelTemplateMocks()).toThrow();
    expect(localStorage.getItem(LABEL_TEMPLATE_STORAGE_KEY)).toBe("{}");
  });
});
