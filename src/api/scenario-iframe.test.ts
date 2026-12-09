import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/api/http", () => ({ default: httpMock }));
import * as scenarioIframeApi from "@/api/scenario-iframe";

describe("场景工作台 API 业务响应", () => {
  beforeEach(() => vi.clearAllMocks());

  it("从后端查询审核历史并传递筛选条件", async () => {
    const data = {
      current: null,
      history: { list: [], total: 0, pageNo: 1, pageSize: 100 },
    };
    const query = { itemId: 12, pageNo: 1, pageSize: 100 };
    httpMock.get.mockResolvedValue({ data: { code: "0", data } });

    await expect(
      scenarioIframeApi.getScenarioIframeQualityRecordsApi(10, query),
    ).resolves.toEqual(data);
    expect(httpMock.get).toHaveBeenCalledWith(
      "/production/quality-tasks/10/quality-records",
      { params: query, redirectOnNotFound: false },
    );
  });

  it.each([undefined, "GLOBAL", "NORMAL"] as const)(
    "标签类型过滤 %s 保持响应与缺省兼容",
    async (labelType) => {
      const data = {
        taskId: 1,
        labels: ["GLOBAL", "NORMAL", "ACTION_SEGMENT"].map(
          (labelType, index) => ({
            labelId: index + 1,
            labelType,
          }),
        ),
      };
      httpMock.get.mockResolvedValue({ data: { code: "0", data } });
      const result = await scenarioIframeApi.getScenarioIframeLabelConfigApi(
        1,
        labelType,
      );
      expect(result.labels).toEqual(
        data.labels.filter(
          (label) => !labelType || label.labelType === labelType,
        ),
      );
      expect(data.labels).toHaveLength(3);
      expect(httpMock.get).toHaveBeenCalledWith(
        "/production/annotation-tasks/1/label-config",
      );
    },
  );
  it.each([true, false])(
    "人工 MODIFY 覆盖同帧模型结果 clearDeletes=%s",
    async (clearDeletes) => {
      const model = { id: 1, source: "MODEL", reviewAction: null };
      const modified = {
        id: 2,
        source: "HUMAN",
        reviewAction: "MODIFY",
        originObjectId: 1,
      };
      const unlinked = {
        id: 3,
        source: "HUMAN",
        reviewAction: "MODIFY",
        originObjectId: null,
      };
      const missing = {
        id: 4,
        source: "HUMAN",
        reviewAction: "MODIFY",
        originObjectId: 99,
      };
      const data = {
        itemId: 2,
        annotationResultId: 3,
        GLOBAL: [],
        FRAME: [
          { frameId: 10, objects: [model, modified, unlinked, missing] },
          { frameId: 11, objects: [model] },
        ],
      };
      httpMock.post.mockResolvedValue({ data: { code: "0", data } });
      const result = await scenarioIframeApi.queryScenarioIframeAnnotationsApi(
        1,
        2,
        {
          scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: [] },
          clearDeletes,
        },
      );
      expect(result.FRAME![0]?.objects.map((object) => object.id)).toEqual(
        clearDeletes ? [2, 3, 4] : [1, 2, 3, 4],
      );
      expect(result.FRAME![1]?.objects.map((object) => object.id)).toEqual([1]);
      expect(data.FRAME[0]?.objects).toHaveLength(4);
    },
  );

  it.each([undefined, true, false])(
    "删除覆盖过滤 clearDeletes=%s",
    async (clearDeletes) => {
      const objects = [
        { id: 1, source: "MODEL", reviewAction: null },
        { id: 2, source: "HUMAN", reviewAction: "DELETE", originObjectId: 1 },
        { id: 3, source: "HUMAN", reviewAction: "ADD", originObjectId: 1 },
        { id: 4, source: "MODEL", reviewAction: null },
        {
          id: 5,
          source: "HUMAN",
          reviewAction: "DELETE",
          originObjectId: null,
        },
        { id: 6, source: "HUMAN", reviewAction: "DELETE", originObjectId: 99 },
        { id: 7, source: "HUMAN", reviewAction: "DELETE", originObjectId: 1 },
      ];
      const data = {
        itemId: 2,
        annotationResultId: 3,
        GLOBAL: [],
        FRAME: [
          { frameId: 10, objects },
          {
            frameId: 11,
            objects: [{ id: 1, source: "MODEL", reviewAction: null }],
          },
        ],
      };
      httpMock.post.mockResolvedValue({ data: { code: "0", data } });
      const result = await scenarioIframeApi.queryScenarioIframeAnnotationsApi(
        1,
        2,
        {
          scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: [10, 11] },
          clearDeletes,
        },
      );
      expect(result.FRAME![0]?.objects.map((object) => object.id)).toEqual(
        clearDeletes === false ? [1, 2, 3, 4, 5, 6, 7] : [3, 4],
      );
      expect(result.FRAME![1]?.objects.map((object) => object.id)).toEqual([1]);
      expect(data.FRAME[0]?.objects).toHaveLength(7);
      expect(httpMock.post).toHaveBeenCalledWith(
        "/production/annotation-tasks/1/items/2/annotation-results/query",
        {
          scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: [10, 11] },
          clearDeletes: clearDeletes ?? true,
        },
      );
    },
  );

  it("仅全局保存符合人工身份与操作约束，不补帧分区", async () => {
    httpMock.post.mockResolvedValue({ data: { code: "0", data: true } });
    const input = {
      GLOBAL: [
        {
          frontId: "global:9",
          labelId: 9,
          name: "天气",
          labelAttributes: { "1": false },
          reviewAction: "ADD" as const,
          classAttributes: { modelObject: null, frontObject: null },
        },
      ],
    };
    await expect(
      scenarioIframeApi.saveScenarioIframeAnnotationsApi(543, 8377, input),
    ).resolves.toBe(true);
    expect(httpMock.post).toHaveBeenCalledExactlyOnceWith(
      "/production/annotation-tasks/543/items/8377/annotation-results/save",
      { ...input, clearDeletes: false },
    );
  });

  it.each([undefined, true, false])(
    "保存标注发送 clearDeletes=%s 的实际值",
    async (clearDeletes) => {
      httpMock.post.mockResolvedValue({ data: { code: "0", data: true } });
      const input = { FRAME: [], clearDeletes };
      await scenarioIframeApi.saveScenarioIframeAnnotationsApi(1, 2, input);
      expect(httpMock.post).toHaveBeenCalledWith(
        "/production/annotation-tasks/1/items/2/annotation-results/save",
        { FRAME: [], clearDeletes: clearDeletes ?? false },
      );
      expect(input.clearDeletes).toBe(clearDeletes);
    },
  );

  it("驳回允许只提交审核结果，不额外保存评论", async () => {
    httpMock.post.mockResolvedValue({ data: { code: "0" } });
    await scenarioIframeApi.reviewScenarioIframeSampleApi(535, 8375, {
      reviewResult: "REJECTED",
    });
    expect(httpMock.post).toHaveBeenCalledExactlyOnceWith(
      "/production/quality-tasks/535/items/8375/review",
      { reviewResult: "REJECTED" },
    );
  });

  it.each(["MUST_FIX", "SUGGESTION"] as const)(
    "审核驳回透传后端意见类型 %s 和质检任务身份",
    async (feedbackType) => {
      httpMock.post.mockResolvedValue({ data: { code: "0" } });
      const input = {
        reviewResult: "REJECTED" as const,
        reason: "请调整位置",
        feedbackType,
      };
      await scenarioIframeApi.reviewScenarioIframeSampleApi(535, 8375, input);
      expect(httpMock.post).toHaveBeenCalledWith(
        "/production/quality-tasks/535/items/8375/review",
        input,
      );
    },
  );

  it("HTTP fulfilled 仍按业务码拒绝错误，并优先采用内层消息", async () => {
    httpMock.get.mockResolvedValue({
      message: "外层",
      data: { code: "1", message: "无权访问" },
    });
    await expect(
      scenarioIframeApi.getScenarioIframeTaskApi(150),
    ).rejects.toThrow("无权访问");
  });

  it("拒绝成功码下缺失的任务详情，避免页面读取空对象", async () => {
    httpMock.get.mockResolvedValue({ data: { code: 0, data: null } });
    await expect(
      scenarioIframeApi.getScenarioIframeTaskApi(150),
    ).rejects.toThrow();
  });

  it("提交样本允许成功响应没有 data", async () => {
    httpMock.post.mockResolvedValue({
      data: { code: "0", message: "success" },
    });
    await expect(
      scenarioIframeApi.submitScenarioIframeSampleApi(150, 112),
    ).resolves.toBeUndefined();
    expect(httpMock.post).toHaveBeenCalledWith(
      "/production/annotation-tasks/150/items/112/submit",
    );
  });

  it("保存标注保留空对象数组的清空语义和 false 返回值", async () => {
    httpMock.post.mockResolvedValue({ data: { code: "0", data: false } });
    const input = { FRAME: [{ frameId: 3716, objects: [] }] };
    await expect(
      scenarioIframeApi.saveScenarioIframeAnnotationsApi(150, 112, input),
    ).resolves.toBe(false);
    expect(httpMock.post).toHaveBeenCalledWith(
      "/production/annotation-tasks/150/items/112/annotation-results/save",
      { ...input, clearDeletes: false },
    );
  });

  it("帧查询可选发送分页参数，默认调用不改变旧请求", async () => {
    httpMock.get.mockResolvedValue({
      data: { code: "0", data: { pageNo: 2, pageSize: 2, total: 3, list: [] } },
    });
    await scenarioIframeApi.getScenarioIframeFramesApi(112, {
      pageNo: 2,
      pageSize: 2,
    });
    expect(httpMock.get).toHaveBeenCalledWith(
      "/production/annotation-items/112/frames",
      {
        params: { pageNo: 2, pageSize: 2 },
      },
    );
    httpMock.get.mockResolvedValue({
      data: {
        code: "0",
        data: { pageNo: 1, pageSize: 10, total: 0, list: [] },
      },
    });
    await scenarioIframeApi.getScenarioIframeFramesApi(112);
    expect(httpMock.get).toHaveBeenLastCalledWith(
      "/production/annotation-items/112/frames",
      undefined,
    );
  });
});
