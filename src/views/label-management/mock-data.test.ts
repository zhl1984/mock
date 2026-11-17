import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";

useMockFileStorage();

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
  name: "保存测试模板",
  category: "image" as const,
  dataType: "image-2d",
  description: "本地数据",
};

describe("label template mock persistence", () => {
  it("保存模板不写入浏览器存储", async () => {
    await createLabelTemplateMock(input);
    expect(localStorage.getItem(LABEL_TEMPLATE_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(LABEL_TEMPLATE_STORAGE_KEY)).toBeNull();
  });
  it("新增编辑复制和删除在会话结束后仍生效", async () => {
    const created = await createLabelTemplateMock(input);
    const copied = (await copyLabelTemplateMock(created.id))!;
    await updateLabelTemplateMock(created.id, { name: "修改后的名称" });
    await deleteLabelTemplateMock(copied.id);
    sessionStorage.clear();
    expect(
      (await getLabelTemplateMocks()).find((item) => item.id === created.id)
        ?.name,
    ).toBe("修改后的名称");
    expect(
      (await getLabelTemplateMocks()).some((item) => item.id === copied.id),
    ).toBe(false);
  });

  it("保留空集合并迁移旧会话数据", async () => {
    sessionStorage.setItem(LABEL_TEMPLATE_STORAGE_KEY, "[]");
    expect(await getLabelTemplateMocks()).toEqual([]);
    sessionStorage.clear();
    expect(await getLabelTemplateMocks()).toEqual([]);
  });

  it("删除的 ID 不分配给新模板", async () => {
    await deleteLabelTemplateMock("0006");
    expect((await createLabelTemplateMock(input)).id).not.toBe("0006");
    const removed = await createLabelTemplateMock(input);
    await deleteLabelTemplateMock(removed.id);
    const created = await createLabelTemplateMock(input);
    expect(created.id).not.toBe(removed.id);
  });

  it("写入失败不修改已有数据", async () => {
    const before = await getLabelTemplateMocks();
    const request = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("disk unavailable"));
    await expect(createLabelTemplateMock(input)).rejects.toThrow();
    request.mockRestore();
    expect(await getLabelTemplateMocks()).toEqual(before);
  });

  it("损坏的持久化记录报错并保留原值", async () => {
    await writeTestMockRecord(LABEL_TEMPLATE_STORAGE_KEY, {});
    await expect(getLabelTemplateMocks()).rejects.toThrow();
    expect(await readTestMockRecord(LABEL_TEMPLATE_STORAGE_KEY)).toEqual({});
  });
});
