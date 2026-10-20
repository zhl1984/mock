import { describe, expect, it } from "vitest";
import { readMockStorage, writeMockStorage } from "./mock-storage";
import {
  failMockFileWrites,
  readTestMockRecord,
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";

useMockFileStorage();
const key = "project-design-v1";
/** 示例业务校验保持 API 读取未知文件时的类型边界。 */
function isNames(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

describe("mock 项目文件存储", () => {
  it("文件保存空集合，不写浏览器并能读取其他客户端的新值", async () => {
    await writeMockStorage(key, []);
    expect(await readTestMockRecord(key)).toEqual([]);
    expect(localStorage.length).toBe(0);
    await writeTestMockRecord(key, ["另一个客户端"]);
    expect(await readMockStorage(key, isNames)).toEqual(["另一个客户端"]);
  });
  it("一次迁移所有已知 mock 键，确认后清理旧值且保留界面偏好", async () => {
    localStorage.setItem(key, '["本地"]');
    sessionStorage.setItem(key, '["旧会话"]');
    localStorage.setItem("scenario-design-v1", "[]");
    localStorage.setItem("theme", "dark");
    expect(await readMockStorage(key, isNames)).toEqual(["本地"]);
    expect(await readTestMockRecord("scenario-design-v1")).toEqual([]);
    expect(localStorage.getItem(key)).toBeNull();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem("theme")).toBe("dark");
  });
  it("文件优先于旧浏览器值，迁移失败保留浏览器原值", async () => {
    await writeTestMockRecord(key, ["文件"]);
    localStorage.setItem(key, '["浏览器"]');
    expect(await readMockStorage(key, isNames)).toEqual(["文件"]);
    localStorage.setItem(key, '["未迁移"]');
    failMockFileWrites();
    await expect(readMockStorage(key, isNames)).rejects.toThrow();
    expect(localStorage.getItem(key)).toBe('["未迁移"]');
  });
  it("无文件返回空值，结构错误反馈且不覆盖，写入失败保持原文件", async () => {
    expect(await readMockStorage(key, isNames)).toBeNull();
    await writeTestMockRecord(key, {});
    await expect(readMockStorage(key, isNames)).rejects.toThrow();
    expect(await readTestMockRecord(key)).toEqual({});
    await writeTestMockRecord(key, ["原值"]);
    failMockFileWrites();
    await expect(writeMockStorage(key, ["新值"])).rejects.toThrow();
    expect(await readMockStorage(key, isNames)).toEqual(["原值"]);
  });
  it("单条损坏的旧记录不阻断其他模块，原文迁入文件且业务读取明确失败", async () => {
    localStorage.setItem("label-template-editor:broken", "{");
    await writeTestMockRecord(key, ["有效项目"]);
    expect(await readMockStorage(key, isNames)).toEqual(["有效项目"]);
    expect(await readTestMockRecord("label-template-editor:broken")).toBe("{");
    expect(localStorage.getItem("label-template-editor:broken")).toBeNull();
    await expect(
      readMockStorage("label-template-editor:broken", isNames),
    ).rejects.toThrow();
  });
  it("磁盘 null 不是缺失文件，必须交给业务校验而不能恢复种子", async () => {
    await writeTestMockRecord(key, null);
    await expect(readMockStorage(key, isNames)).rejects.toThrow();
    expect(await readTestMockRecord(key)).toBeNull();
  });
});
