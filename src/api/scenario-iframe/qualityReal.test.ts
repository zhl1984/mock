import { describe, expect, it, vi } from "vitest";
import { createQualityRealDataSource } from "./qualityReal";
import type { QualitySession } from "@/views/scenario-iframe/layouts/common/qualitySession";

const session: QualitySession = {
  sessionId: "real-session",
  taskId: "518",
  itemId: "8375",
  itemName: "真实样本",
  qualityTaskId: "610",
  dataSource: "real",
  canCreate: true,
  target: {
    scope: "OBJECT",
    objectId: "runtime",
    objectName: "车辆",
    annotationIds: ["runtime"],
  },
  location: { itemId: "8375", annotationObjectId: "12614", trackId: "track" },
};
const record = {
  id: 7,
  qualityTaskId: 610,
  itemId: 8375,
  itemName: "真实样本",
  trackId: "track",
  annotationObjectId: 12614,
  annotationObjectName: "车辆",
  issueLevel: "MUST_FIX" as const,
  description: "位置错误",
  createdAt: "2026-10-28T12:00:00+08:00",
  createdByName: "审核人",
};
const form = { content: " 位置错误 ", severity: "MUST_FIX" as const };

describe("真实质检数据源", () => {
  it("对象使用后端ID，保存后回读真实审核人和时间，分页透传", async () => {
    const api = {
      saveQualityIssue: vi.fn().mockResolvedValue(7),
      getQualityRecords: vi
        .fn()
        .mockResolvedValue({ list: [record], total: 1 }),
    };
    const source = createQualityRealDataSource({ api });
    const result = await source.save(session, form);
    expect(api.saveQualityIssue).toHaveBeenCalledWith(610, {
      itemId: 8375,
      itemName: "真实样本",
      annotationObjectId: 12614,
      annotationObjectName: "车辆",
      trackId: "track",
      description: "位置错误",
      issueLevel: "MUST_FIX",
    });
    expect(result).toMatchObject({
      dataSource: "real",
      qcId: "7",
      reviewerName: "审核人",
      createdAt: record.createdAt,
      location: { annotationObjectId: "12614" },
    });
    await source.list(session, 2, 10);
    expect(api.getQualityRecords).toHaveBeenLastCalledWith(610, {
      pageNo: 2,
      pageSize: 10,
    });
  });
  it("回读失败重试只查询，不重复写入；未保存对象不能冒充后端ID", async () => {
    const api = {
      saveQualityIssue: vi.fn().mockResolvedValue(7),
      getQualityRecords: vi
        .fn()
        .mockRejectedValueOnce(new Error("网络错误"))
        .mockResolvedValue({ list: [record], total: 1 }),
    };
    const source = createQualityRealDataSource({ api });
    await expect(source.save(session, form)).rejects.toThrow("网络错误");
    await expect(
      source.save(session, { ...form, content: "修改后的正文" }),
    ).rejects.toThrow("已经保存");
    await source.save(session, form);
    expect(api.saveQualityIssue).toHaveBeenCalledTimes(1);
    await expect(
      source.save(
        {
          ...session,
          sessionId: "unsaved",
          location: { itemId: "8375", annotationObjectId: "uuid" },
        },
        form,
      ),
    ).rejects.toThrow("对象尚未保存");
    expect(api.saveQualityIssue).toHaveBeenCalledTimes(1);
  });
  it("样本意见不携带对象ID，缺质量任务身份明确拒绝", async () => {
    const api = {
      saveQualityIssue: vi.fn().mockResolvedValue(7),
      getQualityRecords: vi.fn().mockResolvedValue({
        list: [{ ...record, annotationObjectId: null, trackId: null }],
        total: 1,
      }),
    };
    const source = createQualityRealDataSource({ api });
    const result = await source.save(
      { ...session, target: { scope: "SAMPLE", itemId: "8375" } },
      form,
    );
    expect(result.target.scope).toBe("SAMPLE");
    expect(api.saveQualityIssue.mock.calls[0]![1]).not.toHaveProperty(
      "annotationObjectId",
    );
    await expect(
      source.list({ ...session, qualityTaskId: "" }, 1, 10),
    ).rejects.toThrow("质检任务");
  });
});
