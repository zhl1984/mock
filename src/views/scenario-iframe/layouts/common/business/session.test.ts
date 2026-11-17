import { describe, expect, it, vi } from "vitest";
import type {
  ScenarioIframeAnnotationObject,
  ScenarioIframeAnnotationsResult,
  ScenarioIframeLabelConfig,
  ScenarioIframeGlobalLabelAttribute,
  ScenarioIframeTask,
} from "@/api/scenario-iframe";
import { createScenarioBusinessSession } from "./session";
import {
  decodeRoadPcObject,
  encodeRoadPcObject,
} from "../../road/pc/objectCodec";
import type { scenarioIframeApi } from "../../../api";

// 测试替身沿用真实 API 签名，确保分页参数和保存载荷断言同时受类型检查。
type ScenarioBusinessApi = typeof scenarioIframeApi;

/** 使用协议数据隔离网络，验证公共会话而不是工作台几何算法。 */
function fixture() {
  const task: ScenarioIframeTask = {
    id: 1,
    taskType: "ANNOTATION",
    productionTaskType: "NORMAL_ANNOTATION",
    projectCode: "P",
    designerId: 1,
    annotatorId: 1,
    status: "ANNOTATING",
    samples: [
      { itemId: 10, itemName: "A", itemOrder: 1 },
      { itemId: 20, itemName: "B", itemOrder: 2 },
    ],
  };
  const labelConfig: ScenarioIframeLabelConfig = {
    taskId: 1,
    projectCode: "P",
    labelTemplateId: 1,
    labelTemplateVersionId: 1,
    labels: [
      ...[
        {
          labelId: 1,
          labelType: "NORMAL",
          labelName: "测试",
          labelColor: null,
          attributes: [],
          toolBinding: null,
        },
      ].map((label) => ({ ...label, labelType: "NORMAL" as const })),
    ],
  };
  const api = {
    getTaskInfo: vi.fn<ScenarioBusinessApi["getTaskInfo"]>(async () => task),
    getLabelConfig: vi.fn<ScenarioBusinessApi["getLabelConfig"]>(
      async () => labelConfig,
    ),
    getFrames: vi.fn<ScenarioBusinessApi["getFrames"]>(async () => ({
      pageNo: 1,
      pageSize: 2,
      total: 2,
      list: [
        { frameId: 100, frameKey: "a", sequenceNo: 1, timestamp: 0 },
        { frameId: 101, frameKey: "b", sequenceNo: 2, timestamp: 1 },
      ],
    })),
    queryAnnotations: vi.fn<ScenarioBusinessApi["queryAnnotations"]>(async () =>
      result(),
    ),
    saveAnnotations: vi.fn<ScenarioBusinessApi["saveAnnotations"]>(
      async () => true,
    ),
    submitSample: vi.fn<ScenarioBusinessApi["submitSample"]>(async () => {}),
  };
  return { api, session: createScenarioBusinessSession(api) };
}

/** 完整对象保留原始几何，公共层只处理来源关系。 */
function object(
  id: number,
  source: "MODEL" | "HUMAN",
  originObjectId: number | null = null,
  reviewAction: "ADD" | "MODIFY" | "DELETE" | null = null,
): ScenarioIframeAnnotationObject {
  return {
    id,
    source,
    originObjectId,
    reviewAction,
    name: null,
    labelId: 1,
    labelAttributes: { value: false },
    trackId: null,
    classAttributes: null,
    confidence: 1,
    createdBy: null,
    createdByName: null,
    createdAt: "",
    updatedAt: "",
  };
}

/** 每帧必须显式出现，空数组才代表已确认空帧。 */
function result(
  frameId = 100,
  objects: ScenarioIframeAnnotationObject[] = [],
): ScenarioIframeAnnotationsResult {
  return {
    itemId: 10,
    annotationResultId: 30,
    GLOBAL: [],
    scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: [frameId] },
    FRAME: [{ frameId, objects }],
  };
}

/** 手动控制响应顺序以覆盖切换后的迟到结果。 */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("公共业务会话只读恢复", () => {
  it("同任务并发合并请求，快照与缓存隔离", async () => {
    const { api, session } = fixture();
    const [first] = await Promise.all([
      session.loadTask(1),
      session.loadTask("1"),
    ]);
    first.task.samples.splice(0);
    expect((await session.loadTask(1)).task.samples).toHaveLength(2);
    expect(api.getTaskInfo).toHaveBeenCalledTimes(1);
    expect(api.getLabelConfig).toHaveBeenCalledTimes(1);
  });

  it("校验任务身份和样本归属，不发出错误样本请求", async () => {
    const { api, session } = fixture();
    await expect(session.loadItem(1, 999)).rejects.toThrow();
    expect(api.getFrames).not.toHaveBeenCalled();
    await expect(session.loadTask(2)).rejects.toThrow();
  });

  it("标签配置身份不匹配时拒绝初始化", async () => {
    const { api, session } = fixture();
    api.getLabelConfig.mockImplementationOnce(async () => ({
      taskId: 2,
      projectCode: "P",
      labelTemplateId: 1,
      labelTemplateVersionId: 1,
      labels: [],
    }));
    await expect(session.loadTask(1)).rejects.toThrow();
  });

  it("拒绝不完整帧列表及重复帧，不把首分页视为全样本", async () => {
    const { api, session } = fixture();
    api.getFrames.mockImplementationOnce(async () => ({
      pageNo: 1,
      pageSize: 2,
      total: 3,
      list: [],
    }));
    await expect(session.loadItem(1, 10)).rejects.toThrow();
    expect(session.getSnapshot().frames).toBeUndefined();
    await session.loadItem(1, 10);
    expect(session.getSnapshot().frames?.list).toHaveLength(2);
  });

  it("按服务端 pageSize 拉取全部帧分页，并拒绝重复或提前空页", async () => {
    const { api, session } = fixture();
    api.getFrames.mockImplementation(async (_itemId, query) => {
      if (!query) {
        return {
          pageNo: 1,
          pageSize: 2,
          total: 3,
          list: [
            { frameId: 100, frameKey: "a", sequenceNo: 1, timestamp: 0 },
            { frameId: 101, frameKey: "b", sequenceNo: 2, timestamp: 1 },
          ],
        };
      }
      return {
        pageNo: query.pageNo!,
        pageSize: query.pageSize!,
        total: 3,
        list: [{ frameId: 102, frameKey: "c", sequenceNo: 3, timestamp: 2 }],
      };
    });
    await session.loadItem(1, 10);
    expect(
      session.getSnapshot().frames?.list.map((frame) => frame.frameId),
    ).toEqual([100, 101, 102]);
    expect(api.getFrames).toHaveBeenNthCalledWith(2, 10, {
      pageNo: 2,
      pageSize: 2,
    });

    const { api: brokenApi, session: brokenSession } = fixture();
    brokenApi.getFrames.mockImplementation(async (_itemId, query) =>
      query
        ? { pageNo: 2, pageSize: 2, total: 4, list: [] }
        : {
            pageNo: 1,
            pageSize: 2,
            total: 4,
            list: [
              { frameId: 100, frameKey: "a", sequenceNo: 1, timestamp: 0 },
              { frameId: 101, frameKey: "b", sequenceNo: 2, timestamp: 1 },
            ],
          },
    );
    await expect(brokenSession.loadItem(1, 10)).rejects.toThrow();
  });

  it("保留原始 MODEL/HUMAN 和删除标记，仅投影有效对象", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValueOnce(
      result(100, [
        object(1, "MODEL"),
        object(2, "MODEL"),
        object(3, "MODEL"),
        object(4, "HUMAN", 1, "MODIFY"),
        object(5, "HUMAN", 2, "DELETE"),
        object(6, "HUMAN", null, "ADD"),
      ]),
    );
    await session.loadItem(1, 10);
    const queried = await session.queryFrames(1, 10, [100]);
    expect(queried.GLOBAL).toEqual([]);
    const frame = session.getFrame(100)!;
    expect(frame.modelObjects.map(({ id }) => id)).toEqual([1, 2, 3]);
    expect(frame.humanObjects.map(({ id }) => id)).toEqual([4, 5, 6]);
    expect(frame.effectiveObjects.map(({ id }) => id)).toEqual([3, 4, 6]);
    frame.objects.splice(0);
    queried.FRAME![0]!.objects.splice(0);
    expect(session.getFrame(100)?.objects).toHaveLength(6);
    await session.queryFrames(1, 10, [100]);
    expect(api.queryAnnotations).toHaveBeenCalledTimes(1);
  });

  it("显式空帧可缓存，未知帧与错误上下文拒绝查询", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    expect(session.getFrame(100)?.effectiveObjects).toEqual([]);
    await expect(session.queryFrames(1, 10, [999])).rejects.toThrow();
    await expect(session.queryFrames(1, 20, [100])).rejects.toThrow();
    expect(api.queryAnnotations).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      ...result(),
      FRAME: [{ frameId: 100, model: { objects: [] }, human: { objects: [] } }],
    },
    { ...result(), FRAME: [] },
    { ...result(), itemId: 20 },
    result(100, [
      {
        ...object(1, "MODEL"),
        source: "OTHER",
      } as unknown as ScenarioIframeAnnotationObject,
    ]),
    result(100, [
      {
        ...object(1, "MODEL"),
        labelId: undefined,
      } as unknown as ScenarioIframeAnnotationObject,
    ]),
    result(100, [
      {
        ...object(1, "MODEL"),
        id: undefined,
      } as unknown as ScenarioIframeAnnotationObject,
    ]),
  ])("坏协议不会默认为空帧或污染缓存 %#", async (invalid) => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValueOnce(
      invalid as ScenarioIframeAnnotationsResult,
    );
    await session.loadItem(1, 10);
    await expect(session.queryFrames(1, 10, [100])).rejects.toThrow();
    expect(session.getFrame(100)).toBeUndefined();
  });

  it("同样本不同批次并发查询互不取消", async () => {
    const { api, session } = fixture();
    const first = deferred<ScenarioIframeAnnotationsResult>();
    const second = deferred<ScenarioIframeAnnotationsResult>();
    api.queryAnnotations
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    await session.loadItem(1, 10);
    const pending = [
      session.queryFrames(1, 10, [100]),
      session.queryFrames(1, 10, [101]),
    ];
    second.resolve(result(101));
    first.resolve(result(100));
    await Promise.all(pending);
    expect(session.getFrame(100)).toBeDefined();
    expect(session.getFrame(101)).toBeDefined();
  });

  it("同样本并发初始化只加载一次帧列表", async () => {
    const { api, session } = fixture();
    await Promise.all([session.loadItem(1, 10), session.loadItem("1", "10")]);
    expect(api.getFrames).toHaveBeenCalledTimes(1);
  });

  it("切任务拒绝已命中缓存但尚未交付的旧初始化", async () => {
    const { session } = fixture();
    await session.loadItem(1, 10);
    const old = session.loadItem(1, 10);
    const rejected = expect(old).rejects.toThrow();
    await expect(session.loadTask(2)).rejects.toThrow();
    await rejected;
    expect(session.getSnapshot().taskId).toBe(2);
    expect(session.getSnapshot().frames).toBeUndefined();
  });

  it("已销毁会话的样本请求不重新建立上下文", async () => {
    const { session } = fixture();
    session.destroy();
    await expect(session.loadItem(1, 10)).rejects.toThrow();
    expect(session.getSnapshot()).toEqual({ cachedFrameIds: [] });
  });

  it("保留允许缺少标签的删除墓碑", async () => {
    const { api, session } = fixture();
    const tombstone = {
      ...object(2, "HUMAN", 1, "DELETE"),
      labelId: null,
    } as unknown as ScenarioIframeAnnotationObject;
    api.queryAnnotations.mockResolvedValueOnce(
      result(100, [object(1, "MODEL"), tombstone]),
    );
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    expect(session.getFrame(100)?.humanObjects).toEqual([tombstone]);
    expect(session.getFrame(100)?.effectiveObjects).toEqual([]);
  });

  it("拒绝重复帧身份，不用总数相等掩盖重复", async () => {
    const { api, session } = fixture();
    const duplicate = {
      frameId: 100,
      frameKey: "a",
      sequenceNo: 1,
      timestamp: 0,
    };
    api.getFrames.mockResolvedValueOnce({
      pageNo: 1,
      pageSize: 2,
      total: 2,
      list: [duplicate, duplicate],
    });
    await expect(session.loadItem(1, 10)).rejects.toThrow();
    expect(session.getSnapshot().frames).toBeUndefined();
  });

  it("同任务切样本失败保留原上下文和可编辑缓存", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    const before = session.getSnapshot();
    api.getFrames.mockRejectedValueOnce(new Error("目标帧查询失败"));
    await expect(session.loadItem(1, 20)).rejects.toThrow("目标帧查询失败");
    expect(session.getSnapshot()).toEqual(before);
    expect(session.getFrame(100)?.objects).toEqual([]);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValue(result(100, [saved()]));
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledWith(1, 10, expect.anything());
  });

  it("并发切样本只接受最后请求，旧成功不覆盖新失败后保留的上下文", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    const before = session.getSnapshot();
    const page = await api.getFrames(10);
    const delayed = deferred<typeof page>();
    api.getFrames.mockReturnValueOnce(delayed.promise);
    const first = session.loadItem(1, 20);
    const rejected = expect(first).rejects.toThrow("过期");
    await vi.waitFor(() => expect(api.getFrames).toHaveBeenCalledTimes(3));
    await expect(session.loadItem(1, 999)).rejects.toThrow(
      "样本不属于当前任务",
    );
    delayed.resolve(page);
    await rejected;
    expect(session.getSnapshot()).toEqual(before);
    expect(session.getFrame(100)).toBeDefined();
  });

  it("切样本尚未完成时返回原样本，迟到目标不清除原缓存", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    const page = await api.getFrames(10);
    const delayed = deferred<typeof page>();
    api.getFrames.mockReturnValueOnce(delayed.promise);
    const switching = session.loadItem(1, 20);
    const rejected = expect(switching).rejects.toThrow("过期");
    await vi.waitFor(() => expect(api.getFrames).toHaveBeenCalledTimes(3));
    await session.loadItem(1, 10);
    delayed.resolve(page);
    await rejected;
    expect(session.getSnapshot().itemId).toBe(10);
    expect(session.getFrame(100)).toBeDefined();
  });

  it("销毁期间的候选样本响应不能重新建立会话", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    const page = await api.getFrames(10);
    const delayed = deferred<typeof page>();
    api.getFrames.mockReturnValueOnce(delayed.promise);
    const switching = session.loadItem(1, 20);
    const rejected = expect(switching).rejects.toThrow("销毁");
    await vi.waitFor(() => expect(api.getFrames).toHaveBeenCalledTimes(3));
    session.destroy();
    delayed.resolve(page);
    await rejected;
    expect(session.getSnapshot()).toEqual({ cachedFrameIds: [] });
  });

  it("切样本期间新增草稿时拒绝提交切换，原草稿不被清理", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    const page = await api.getFrames(10);
    const delayed = deferred<typeof page>();
    api.getFrames.mockReturnValueOnce(delayed.promise);
    const switching = session.loadItem(1, 20);
    const rejected = expect(switching).rejects.toThrow("未保存");
    await vi.waitFor(() => expect(api.getFrames).toHaveBeenCalledTimes(3));
    session.replaceFrame(100, [draft()]);
    delayed.resolve(page);
    await rejected;
    expect(session.getSnapshot().itemId).toBe(10);
    expect(session.getFrameDraft(100)).toHaveLength(1);
  });

  it("切样本提交后拒绝加载期间启动的旧标注响应", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    const page = await api.getFrames(10);
    const delayedPage = deferred<typeof page>();
    const delayedObjects = deferred<ScenarioIframeAnnotationsResult>();
    api.getFrames.mockReturnValueOnce(delayedPage.promise);
    api.queryAnnotations.mockReturnValueOnce(delayedObjects.promise);
    const switching = session.loadItem(1, 20);
    const old = session.queryFrames(1, 10, [100]);
    const rejected = expect(old).rejects.toThrow();
    delayedPage.resolve(page);
    await switching;
    delayedObjects.resolve(result());
    await rejected;
    expect(session.getSnapshot().itemId).toBe(20);
    expect(session.getFrame(100)).toBeUndefined();
  });

  it("切样本清理旧缓存并拒绝迟到响应", async () => {
    const { api, session } = fixture();
    const delayed = deferred<ScenarioIframeAnnotationsResult>();
    api.queryAnnotations.mockReturnValueOnce(delayed.promise);
    await session.loadItem(1, 10);
    const old = session.queryFrames(1, 10, [100]);
    const rejected = expect(old).rejects.toThrow();
    await session.loadItem(1, 20);
    delayed.resolve(result());
    await rejected;
    expect(session.getFrame(100)).toBeUndefined();
    expect(session.getSnapshot().itemId).toBe(20);
  });

  it("destroy 清理会话且拒绝迟到结果和后续加载", async () => {
    const { api, session } = fixture();
    const delayed = deferred<ScenarioIframeAnnotationsResult>();
    api.queryAnnotations.mockReturnValueOnce(delayed.promise);
    await session.loadItem(1, 10);
    const pending = session.queryFrames(1, 10, [100]);
    const rejected = expect(pending).rejects.toThrow();
    session.destroy();
    delayed.resolve(result());
    await rejected;
    expect(session.getFrame(100)).toBeUndefined();
    await expect(session.loadTask(1)).rejects.toThrow();
  });
});

/** 有稳定前端身份的可编辑几何快照，用于确认保存后的 ID 回填。 */
function draft(frontId = "new-1") {
  return {
    frontId,
    source: "HUMAN" as const,
    name: "测试对象",
    labelId: 1,
    labelAttributes: { boolean: false, number: 0 },
    trackId: null,
    classAttributes: { modelObject: null, frontObject: { id: frontId } },
  };
}

/** 将服务端生成的身份与提交的前端标识关联。 */
function saved(id = 8, frontId = "new-1") {
  return { ...object(id, "HUMAN", null, "ADD"), ...draft(frontId), id };
}

describe("公共业务会话编辑保存", () => {
  it("整批帧校验后统一写入，重复同步及空批次不制造版本", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValue({
      ...result(),
      FRAME: [result(100).FRAME[0]!, result(101).FRAME[0]!],
    });
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100, 101]);
    const frames = [
      { frameId: 100, objects: [draft("frame-100")] },
      { frameId: 101, objects: [draft("frame-101")] },
    ];
    session.replaceFrames(frames);
    expect(session.getSnapshot()).toMatchObject({
      revision: 1,
      dirtyFrameIds: [100, 101],
    });
    expect(session.getFrameDraft(100)?.[0]?.frontId).toBe("frame-100");
    expect(session.getFrameDraft(101)?.[0]?.frontId).toBe("frame-101");
    session.replaceFrames(frames);
    session.replaceFrames([]);
    expect(session.getSnapshot().revision).toBe(1);
  });

  it.each(["未知帧", "重复帧", "对象校验失败"])(
    "多帧替换遇到%s 时保留既有草稿和版本",
    async (failure) => {
      const { api, session } = fixture();
      api.queryAnnotations.mockResolvedValue({
        ...result(),
        FRAME: [result(100).FRAME[0]!, result(101).FRAME[0]!],
      });
      await session.loadItem(1, 10);
      await session.queryFrames(1, 10, [100, 101]);
      session.replaceFrame(100, [draft("existing")]);
      const before = session.getSnapshot();
      const existing = session.getFrameDraft(100);
      const second = {
        frameId: failure === "未知帧" ? 999 : failure === "重复帧" ? 100 : 101,
        objects:
          failure === "对象校验失败"
            ? [draft("duplicate"), draft("duplicate")]
            : [draft("second")],
      };
      expect(() =>
        session.replaceFrames([
          { frameId: 100, objects: [draft("changed")] },
          second,
        ]),
      ).toThrow();
      expect(session.getSnapshot()).toEqual(before);
      expect(session.getFrameDraft(100)).toEqual(existing);
      expect(session.getFrameDraft(101)).toBeUndefined();
    },
  );

  it.each(["MANUAL", "INTERPOLATION", null] as const)(
    "生成方式 %s 经过完整草稿、保存和回读，保留同帧未改插值",
    async (generationType) => {
      const { api, session } = fixture();
      const untouched = {
        ...saved(3, "keep"),
        generationType: "INTERPOLATION" as const,
      };
      api.queryAnnotations.mockResolvedValue(result(100, [untouched]));
      await session.loadItem(1, 10);
      await session.queryFrames(1, 10, [100]);
      session.replaceFrame(100, [{ ...draft(), generationType }, untouched]);
      expect(session.getFrameDraft(100)?.[0].generationType).toBe(
        generationType,
      );
      api.queryAnnotations.mockResolvedValue(
        result(100, [{ ...saved(), generationType }, untouched]),
      );
      await session.save();
      expect(api.saveAnnotations.mock.calls[0]?.[2].FRAME![0]?.objects).toEqual(
        [
          expect.objectContaining({ generationType }),
          expect.objectContaining({ id: 3, generationType: "INTERPOLATION" }),
        ],
      );
      expect(session.getFrame(100)?.effectiveObjects[0].generationType).toBe(
        generationType,
      );
    },
  );
  it("共享旧调用省略生成方式时保留查询与前草稿值，删除覆盖置 null", async () => {
    const { api, session } = fixture();
    const model = object(2, "MODEL");
    const human = {
      ...saved(8),
      generationType: "INTERPOLATION" as const,
      originObjectId: 2,
      reviewAction: "MODIFY" as const,
    };
    api.queryAnnotations.mockResolvedValue(result(100, [model, human]));
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [{ ...draft(), id: 8, originObjectId: 2 }]);
    expect(session.getFrameDraft(100)?.[0].generationType).toBe(
      "INTERPOLATION",
    );
    session.replaceFrame(100, [
      { ...draft(), id: 8, originObjectId: 2, generationType: "MANUAL" },
    ]);
    session.replaceFrame(100, [{ ...draft(), id: 8, originObjectId: 2 }]);
    expect(session.getFrameDraft(100)?.[0].generationType).toBe("MANUAL");
    session.replaceFrame(100, []);
    expect(session.getFrameDraft(100)?.[0]).toMatchObject({
      reviewAction: "DELETE",
      generationType: null,
      classAttributes: null,
    });
  });

  it("PC 纯关键标记反复保存沿用人工覆盖身份且保留同帧其他对象", async () => {
    const { api, session } = fixture();
    const geometry = {
      type: "3D_BOX",
      center3D: { x: 1, y: 2, z: 3 },
      size3D: { x: 4, y: 2, z: 1 },
      rotation3D: { x: 0, y: 0, z: 0 },
    };
    const model = {
      ...object(2, "MODEL"),
      classAttributes: encodeRoadPcObject(geometry, "model-2"),
    };
    const untouched = saved(3, "human-3");
    api.queryAnnotations.mockResolvedValue(result(100, [model, untouched]));
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    // 覆盖模型后连续取消、恢复再取消，验证 JSON 内标记参与脏比较和身份回填。
    for (const keyFrame of [true, false, true, false]) {
      const classAttributes = encodeRoadPcObject(
        { ...geometry, keyFrame },
        "model-2",
      );
      session.replaceFrame(100, [
        { ...draft("model-2"), id: 2, classAttributes },
        untouched,
      ]);
      expect(session.getSnapshot().dirtyFrameIds).toEqual([100]);
      const override = {
        ...saved(8, "model-2"),
        originObjectId: 2,
        reviewAction: "MODIFY" as const,
        classAttributes,
      };
      api.queryAnnotations.mockResolvedValue(
        result(100, [model, override, untouched]),
      );
      await session.save();
      const calls = api.saveAnnotations.mock.calls;
      const objects = calls[calls.length - 1]?.[2].FRAME![0]?.objects;
      expect(objects).toHaveLength(2);
      expect(objects).toContainEqual(
        expect.objectContaining({
          frontId: "model-2",
          originObjectId: 2,
          reviewAction: "MODIFY",
          classAttributes,
        }),
      );
      expect(
        objects?.find((item) => item.frontId === "model-2"),
      ).not.toHaveProperty("isKeyFrame");
      expect(objects).toContainEqual(
        expect.objectContaining({ id: 3, frontId: "human-3" }),
      );
      const restored = session
        .getFrame(100)
        ?.effectiveObjects.find((item) => item.id === 8);
      expect(decodeRoadPcObject(restored!).keyFrame).toBe(keyFrame);
      expect(session.getSnapshot().dirtyFrameIds).toEqual([]);
    }
    expect(api.saveAnnotations).toHaveBeenCalledTimes(4);
    expect(
      api.saveAnnotations.mock.calls[1]?.[2].FRAME![0]?.objects[0]?.id,
    ).toBe(8);
    expect(session.getFrame(100)?.modelObjects).toEqual([model]);
  });

  it.each([true, false])(
    "关键帧 %s 仅通过 classAttributes.keyFrame 保存回读",
    async (keyFrame) => {
      const { api, session } = fixture();
      await session.loadItem(1, 10);
      await session.queryFrames(1, 10, [100]);
      const input = {
        ...draft(),
        // 旧调用方残留的外层值必须被保存快照过滤。
        isKeyFrame: !keyFrame,
        classAttributes: {
          modelObject: null,
          keyFrame,
          frontObject: { id: "new-1" },
        },
      };
      session.replaceFrame(100, [input]);
      expect(session.getFrameDraft(100)?.[0]).not.toHaveProperty("isKeyFrame");
      // 后端完整保存 JSON，回读应恢复身份且不增加对象顶层关键字段。
      api.queryAnnotations.mockResolvedValue(
        result(100, [
          {
            ...saved(),
            classAttributes: input.classAttributes,
          },
        ]),
      );
      await session.save();
      expect(api.saveAnnotations.mock.calls[0]?.[2]).toMatchObject({
        FRAME: [
          {
            objects: [
              {
                classAttributes: {
                  keyFrame,
                  frontObject: { id: "new-1" },
                },
              },
            ],
          },
        ],
      });
      expect(
        api.saveAnnotations.mock.calls[0]?.[2].FRAME![0]?.objects[0],
      ).not.toHaveProperty("isKeyFrame");
      expect(session.getFrameDraft(100)).toBeUndefined();
      expect(session.getSnapshot().dirtyFrameIds).toEqual([]);
      expect(
        session.getFrame(100)?.effectiveObjects[0].classAttributes,
      ).toMatchObject({ keyFrame });
    },
  );
  it.each([
    { submitted: true, received: undefined },
    { submitted: true, received: false },
    { submitted: false, received: true },
  ])(
    "关键帧提交 $submitted、回读 $received 不阻断身份恢复及再次保存",
    async ({ submitted, received }) => {
      const { api, session } = fixture();
      await session.loadItem(1, 10);
      await session.queryFrames(1, 10, [100]);
      const queries = api.queryAnnotations.mock.calls.length;
      const input = {
        ...draft(),
        generationType: "MANUAL" as const,
        classAttributes: { ...draft().classAttributes, keyFrame: submitted },
      };
      session.replaceFrame(100, [input]);
      // 迁移旧储藏的回读边界：本地标记不提前保存，正式 JSON 值不作为身份匹配条件。
      expect(api.saveAnnotations).not.toHaveBeenCalled();
      expect(api.queryAnnotations).toHaveBeenCalledTimes(queries);
      api.queryAnnotations.mockResolvedValue(
        result(100, [
          {
            ...saved(),
            generationType: "MANUAL",
            classAttributes: {
              ...draft().classAttributes,
              ...(received === undefined ? {} : { keyFrame: received }),
            },
          },
        ]),
      );
      await expect(session.save()).resolves.toMatchObject({
        dirtyFrameIds: [],
      });
      expect(session.getSnapshot().pendingIdentityFrameIds).toEqual([]);
      const restored = session.getFrame(100)?.effectiveObjects[0];
      expect(restored?.classAttributes?.keyFrame ?? false).toBe(
        received ?? false,
      );
      // 回读身份沿用到下一次真实编辑，不能卡在旧版本的回读重试或重复新增。
      session.replaceFrame(100, [{ ...input, id: 8, name: "再次编辑" }]);
      await expect(session.save()).resolves.toMatchObject({
        dirtyFrameIds: [],
      });
      expect(api.saveAnnotations).toHaveBeenCalledTimes(2);
      expect(api.saveAnnotations.mock.lastCall?.[2].FRAME![0]?.objects).toEqual(
        [
          expect.objectContaining({
            id: 8,
            name: "再次编辑",
            generationType: "MANUAL",
            classAttributes: expect.objectContaining({ keyFrame: submitted }),
          }),
        ],
      );
      expect(session.getSnapshot().pendingIdentityFrameIds).toEqual([]);
    },
  );

  it("预标注展示名称不写入 MODEL，首次人工修改才保存同一名称", async () => {
    const { api, session } = fixture();
    const model = { ...object(2, "MODEL"), name: null };
    api.queryAnnotations.mockResolvedValue(result(100, [model]));
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    const displayModel = {
      ...draft("2"),
      id: 2,
      source: "MODEL" as const,
      name: "测试1",
    };
    session.replaceFrame(100, [displayModel]);
    expect(session.getFrameDraft(100)).toEqual([]);
    expect(session.getFrame(100)?.modelObjects[0].name).toBeNull();

    session.replaceFrame(100, [
      {
        ...displayModel,
        id: null,
        source: "HUMAN",
        originObjectId: 2,
      },
    ]);
    api.queryAnnotations.mockResolvedValue(
      result(100, [
        model,
        {
          ...saved(8, "2"),
          name: "测试1",
          originObjectId: 2,
          reviewAction: "MODIFY",
        },
      ]),
    );
    await session.save();
    const input = api.saveAnnotations.mock.calls[0]?.[2];
    expect(input?.FRAME?.[0].objects).toEqual([
      expect.objectContaining({
        name: "测试1",
        frontId: "2",
        originObjectId: 2,
        reviewAction: "MODIFY",
      }),
    ]);
    expect(session.getFrame(100)?.modelObjects[0].name).toBeNull();
    expect(session.getFrame(100)?.effectiveObjects[0].name).toBe("测试1");
  });

  it("未知帧不允许提交空快照", async () => {
    const { session } = fixture();
    await session.loadItem(1, 10);
    expect(() => session.replaceFrame(100, [])).toThrow();
  });

  it("新增保存回读后再次编辑使用后端 ID，保留 false 和 0", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValue(result(100, [saved()]));
    expect(await session.save()).toEqual({
      frames: [
        { frameId: 100, idMappings: [{ frontId: "new-1", objectId: 8 }] },
      ],
      dirtyFrameIds: [],
    });
    expect(api.saveAnnotations.mock.calls[0]?.[2]).toMatchObject({
      FRAME: [
        {
          frameId: 100,
          objects: [
            {
              frontId: "new-1",
              labelAttributes: { boolean: false, number: 0 },
            },
          ],
        },
      ],
    });
    session.replaceFrame(100, [{ ...draft(), name: "编辑" }]);
    await session.save();
    expect(api.saveAnnotations.mock.calls[1]?.[2]).toMatchObject({
      FRAME: [{ objects: [{ id: 8, name: "编辑" }] }],
    });
  });

  it("MODEL 删除为墓碑，undo 恢复模型时移除墓碑", async () => {
    const { api, session } = fixture();
    const model = {
      ...object(2, "MODEL"),
      ...draft("model-2"),
      id: 2,
      source: "MODEL" as const,
    };
    api.queryAnnotations.mockResolvedValue(result(100, [model]));
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, []);
    expect(session.getFrameDraft(100)).toMatchObject([
      { reviewAction: "DELETE", originObjectId: 2 },
    ]);
    session.replaceFrame(100, [model]);
    expect(session.getFrameDraft(100)).toEqual([]);
  });

  it("回读只含人工覆盖时仍保留模型删除关系", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValue(
      result(100, [{ ...saved(), reviewAction: "MODIFY", originObjectId: 2 }]),
    );
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, []);
    expect(session.getFrameDraft(100)).toMatchObject([
      { id: 8, reviewAction: "DELETE", originObjectId: 2 },
    ]);
  });

  it.each([true, false])(
    "删除回读过滤=%s，不映射墓碑身份且重复同步不重新保存",
    async (filtered) => {
      const { api, session } = fixture();
      const model = {
        ...saved(2, "model-2"),
        source: "MODEL" as const,
        reviewAction: null,
      };
      const keep = {
        ...saved(3, "keep"),
        generationType: "INTERPOLATION" as const,
      };
      api.queryAnnotations.mockResolvedValue(result(100, [model, keep]));
      await session.loadItem(1, 10);
      await session.queryFrames(1, 10, [100]);
      session.replaceFrame(100, [keep]);
      api.queryAnnotations.mockResolvedValue(
        result(
          100,
          filtered ? [keep] : [model, object(9, "HUMAN", 2, "DELETE"), keep],
        ),
      );
      const response = await session.save();
      expect(response.frames[0]?.idMappings).toEqual([
        { frontId: "keep", objectId: 3 },
      ]);
      expect(session.getSnapshot()).toMatchObject({
        dirtyFrameIds: [],
        pendingIdentityFrameIds: [],
      });
      session.replaceFrame(100, [keep]);
      await session.save();
      expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
      expect(session.getFrame(100)?.effectiveObjects).toEqual([keep]);
      // 下一次真实编辑不依赖已被过滤的删除对象，也不能重建它的墓碑。
      const edited = { ...keep, name: "保留对象的新名称" };
      session.replaceFrame(100, [edited]);
      api.queryAnnotations.mockResolvedValue(
        result(
          100,
          filtered
            ? [edited]
            : [model, object(9, "HUMAN", 2, "DELETE"), edited],
        ),
      );
      await session.save();
      const sent = api.saveAnnotations.mock.calls[1]?.[2].FRAME![0]!.objects;
      expect(sent).toContainEqual(
        expect.objectContaining({ id: 3, generationType: "INTERPOLATION" }),
      );
      if (filtered) expect(sent).toHaveLength(1);
    },
  );

  it.each(["MODEL", "MODIFY", "ADD"] as const)(
    "删除 %s 后回读空帧，允许继续保存和切换样本",
    async (kind) => {
      const { api, session } = fixture();
      const initial =
        kind === "MODEL"
          ? { ...saved(2), source: "MODEL" as const, reviewAction: null }
          : {
              ...saved(),
              reviewAction: kind,
              originObjectId: kind === "MODIFY" ? 2 : null,
            };
      api.queryAnnotations.mockResolvedValue(result(100, [initial]));
      await session.loadItem(1, 10);
      await session.queryFrames(1, 10, [100]);
      session.replaceFrame(100, []);
      api.queryAnnotations.mockResolvedValue(result(100, []));
      await session.save();
      session.replaceFrame(100, []);
      await session.save();
      expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
      expect(session.getFrame(100)?.effectiveObjects).toEqual([]);
      await session.loadItem(1, 20);
      expect(session.getSnapshot().itemId).toBe(20);
    },
  );

  it.each([false, true])(
    "删除保存后恢复模型（回读完成前撤销=%s）生成有效 MODIFY，重做仍可删除",
    async (undoDuringRead) => {
      const { api, session } = fixture();
      const model = {
        ...saved(2, "model-2"),
        source: "MODEL" as const,
        reviewAction: null,
      };
      api.queryAnnotations.mockResolvedValue(result(100, [model]));
      await session.loadItem(1, 10);
      await session.queryFrames(1, 10, [100]);
      session.replaceFrame(100, []);
      const delayed = deferred<ScenarioIframeAnnotationsResult>();
      api.queryAnnotations.mockReturnValueOnce(delayed.promise);
      const saving = session.save();
      await Promise.resolve();
      if (undoDuringRead) session.replaceFrame(100, [model]);
      delayed.resolve(result(100, []));
      await saving;
      if (!undoDuringRead) session.replaceFrame(100, [model]);
      expect(session.getFrameDraft(100)).toMatchObject([
        {
          frontId: "model-2",
          reviewAction: "MODIFY",
          originObjectId: 2,
          classAttributes: model.classAttributes,
        },
      ]);
      expect(session.getFrameDraft(100)?.[0]).not.toHaveProperty("id");
      const restored = {
        ...saved(9, "model-2"),
        reviewAction: "MODIFY" as const,
        originObjectId: 2,
      };
      api.queryAnnotations.mockResolvedValueOnce(
        result(100, [model, object(9, "HUMAN", 2, "DELETE")]),
      );
      api.queryAnnotations.mockResolvedValue(result(100, [restored]));
      await session.save();
      expect(api.queryAnnotations).toHaveBeenCalledWith(1, 10, {
        scope: { targetTypes: ["FRAME"], frameIds: [100] },
        clearDeletes: false,
      });
      expect(
        api.saveAnnotations.mock.calls[1]?.[2].FRAME![0]?.objects,
      ).toMatchObject([{ id: 9, reviewAction: "MODIFY", originObjectId: 2 }]);
      // 撤销命令可继续携带旧 MODEL 快照，稳定前端身份仍须复用恢复后的主键。
      session.replaceFrame(100, [model]);
      await session.save();
      expect(api.saveAnnotations).toHaveBeenCalledTimes(2);
      session.replaceFrame(100, []);
      expect(session.getFrameDraft(100)).toMatchObject([
        { id: 9, reviewAction: "DELETE", originObjectId: 2 },
      ]);
      api.queryAnnotations.mockResolvedValue(result(100, []));
      await session.save();
      expect(session.getSnapshot()).toMatchObject({
        dirtyFrameIds: [],
        pendingIdentityFrameIds: [],
      });
      // 删除来源的恢复凭据仅属于当前样本，不得放行其他帧或切样本后的旧命令。
      api.queryAnnotations.mockResolvedValue(result(101, []));
      await session.queryFrames(1, 10, [101]);
      expect(() => session.replaceFrame(101, [model])).toThrow(
        "模型对象不属于已查询帧",
      );
    },
  );

  it("未过滤查询已有墓碑时直接用其 ID 恢复，重复保存不取消恢复", async () => {
    const { api, session } = fixture();
    const model = {
      ...saved(2, "model-2"),
      source: "MODEL" as const,
      reviewAction: null,
    };
    api.queryAnnotations.mockResolvedValue(
      result(100, [model, object(9, "HUMAN", 2, "DELETE")]),
    );
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [model]);
    expect(session.getFrameDraft(100)).toMatchObject([
      { id: 9, reviewAction: "MODIFY", originObjectId: 2 },
    ]);
    const restored = {
      ...saved(9, "model-2"),
      reviewAction: "MODIFY" as const,
      originObjectId: 2,
    };
    api.queryAnnotations.mockResolvedValue(result(100, [restored]));
    await session.save();
    session.replaceFrame(100, [model]);
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
    expect(api.queryAnnotations).toHaveBeenCalledTimes(2);
  });

  it("恢复查询缺失人工身份不提交，重试使用正式 ID 并保留属性", async () => {
    const { api, session } = fixture();
    const human = {
      ...saved(8, "modified"),
      reviewAction: "MODIFY" as const,
      originObjectId: 2,
      generationType: "INTERPOLATION" as const,
    };
    api.queryAnnotations.mockResolvedValue(result(100, [human]));
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, []);
    api.queryAnnotations.mockResolvedValue(result(100, []));
    await session.save();
    session.replaceFrame(100, [human]);
    await expect(session.save()).rejects.toThrow("缺少唯一人工身份");
    expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot().dirtyFrameIds).toEqual([100]);
    api.queryAnnotations.mockResolvedValueOnce(
      result(100, [object(9, "HUMAN", 2, "DELETE")]),
    );
    api.queryAnnotations.mockResolvedValue(result(100, [{ ...human, id: 9 }]));
    await session.save();
    expect(
      api.saveAnnotations.mock.calls[1]?.[2].FRAME![0]?.objects,
    ).toMatchObject([
      {
        id: 9,
        reviewAction: "MODIFY",
        originObjectId: 2,
        generationType: "INTERPOLATION",
        classAttributes: human.classAttributes,
      },
    ]);
    expect(session.getSnapshot().dirtyFrameIds).toEqual([]);
  });

  it("混合删除与新增回读失败仍保留草稿，恢复只查询并验证存活对象身份", async () => {
    const { api, session } = fixture();
    const model = {
      ...saved(2, "model-2"),
      source: "MODEL" as const,
      reviewAction: null,
    };
    api.queryAnnotations.mockResolvedValue(result(100, [model]));
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValue(result(100, []));
    await expect(session.save()).rejects.toThrow("保存后身份未同步");
    expect(session.getSnapshot().pendingIdentityFrameIds).toEqual([100]);
    api.queryAnnotations.mockResolvedValue(result(100, [saved()]));
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
    session.replaceFrame(100, [{ ...draft(), id: 8 }]);
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
  });

  it("保存失败保留草稿，回读失败重试不重复 POST", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    api.saveAnnotations.mockResolvedValueOnce(false);
    await expect(session.save()).rejects.toThrow();
    expect(session.getSnapshot().dirtyFrameIds).toEqual([100]);
    api.queryAnnotations.mockRejectedValueOnce(new Error("回读失败"));
    await expect(session.save()).rejects.toThrow("回读失败");
    expect(session.getSnapshot().pendingIdentityFrameIds).toEqual([100]);
    // PC 每次保存前同步同一完整帧，回读失败重试不应误认作新编辑。
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValue(result(100, [saved()]));
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledTimes(2);
    expect(session.getSnapshot().dirtyFrameIds).toEqual([]);
  });

  it("保存中的新修改不能被旧回读覆盖，新增对象身份仍回填", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    const delayed = deferred<ScenarioIframeAnnotationsResult>();
    api.queryAnnotations.mockReturnValueOnce(delayed.promise);
    const saving = session.save();
    await Promise.resolve();
    session.replaceFrame(100, [{ ...draft(), name: "保存中继续编辑" }]);
    delayed.resolve(result(100, [saved()]));
    await saving;
    expect(session.getSnapshot().dirtyFrameIds).toEqual([100]);
    expect(session.getFrameDraft(100)).toMatchObject([
      { id: 8, name: "保存中继续编辑" },
    ]);
  });

  it("缺失身份映射保持待回读，禁止提交和切换样本", async () => {
    const { session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    await expect(session.save()).rejects.toThrow();
    await expect(session.loadItem(1, 20)).rejects.toThrow();
    expect(session.getSnapshot().itemId).toBe(10);
  });

  it("已保存对象相同快照重复同步不变脏，再次保存不请求写入", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValue(result(100, [saved()]));
    await session.save();
    session.replaceFrame(100, [{ ...draft(), id: 8 }]);
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
  });

  it("模型编辑产生 MODIFY，删除纯人工对象不生成墓碑", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValue(
      result(100, [
        { ...saved(2, "model-2"), source: "MODEL", reviewAction: null },
        saved(3, "human-3"),
      ]),
    );
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [{ ...draft("model-2"), id: 2 }]);
    expect(session.getFrameDraft(100)).toMatchObject([
      { reviewAction: "MODIFY", originObjectId: 2, frontId: "model-2" },
    ]);
    expect(session.getFrameDraft(100)).toHaveLength(1);
    expect(session.getFrameDraft(100)?.[0]?.id).toBeUndefined();
  });

  it("检验不通过仍提交已保存样本，不把必填问题作为提交门槛", async () => {
    const { api, session } = fixture();
    const config = await api.getLabelConfig(1);
    config.labels[0]!.attributes = [
      {
        attributeId: 1,
        attributeName: "必填文本",
        attributeDescription: null,
        sortOrder: 1,
        config: { valueType: "TEXT", required: true },
      },
    ];
    await session.loadItem(1, 10);
    api.queryAnnotations.mockResolvedValueOnce({
      ...result(),
      FRAME: [
        { frameId: 100, objects: [saved()] },
        { frameId: 101, objects: [] },
      ],
    });
    expect(await session.validate()).toMatchObject({
      valid: false,
      errors: [{ attributeId: "1", message: "该字段不能为空" }],
    });
    await expect(session.submit()).resolves.toBeDefined();
    expect(api.submitSample).toHaveBeenCalledExactlyOnceWith(1, 10);
    expect(api.saveAnnotations).not.toHaveBeenCalled();
  });

  it("提交前查询尚未加载帧，提交失败不丢失保存身份", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValueOnce(result(101));
    api.queryAnnotations.mockResolvedValueOnce(result(100, [saved()]));
    api.submitSample.mockRejectedValueOnce(new Error("提交失败"));
    await expect(session.submit()).rejects.toThrow("提交失败");
    expect(api.queryAnnotations).toHaveBeenNthCalledWith(2, 1, 10, {
      scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: [101] },
    });
    expect(session.getSnapshot().dirtyFrameIds).toEqual([]);
    expect(session.getFrame(100)?.humanObjects[0]?.id).toBe(8);
  });

  it("属性检验不阻断提交后，保存失败仍保留草稿且不请求提交", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValueOnce(result(101));
    api.saveAnnotations.mockRejectedValueOnce(new Error("保存失败"));
    await expect(session.submit()).rejects.toThrow("保存失败");
    expect(api.submitSample).not.toHaveBeenCalled();
    expect(session.getSnapshot().dirtyFrameIds).toEqual([100]);
  });

  it("提交保存期间产生新编辑时，保留新草稿且不请求提交", async () => {
    const { api, session } = fixture();
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockResolvedValueOnce(result(101));
    api.queryAnnotations.mockResolvedValueOnce(result(100, [saved()]));
    api.saveAnnotations.mockImplementationOnce(async () => {
      session.replaceFrame(100, [{ ...draft(), name: "保存期间的新名称" }]);
      return true;
    });
    await expect(session.submit()).rejects.toThrow("仍有未保存编辑");
    expect(api.submitSample).not.toHaveBeenCalled();
    expect(session.getFrameDraft(100)?.[0]?.name).toBe("保存期间的新名称");
  });

  it("首次创建冻结当前标签名称与真实配置默认值", async () => {
    const { api, session } = fixture();
    const config = await api.getLabelConfig(1);
    config.labels = [
      {
        labelId: 1,
        labelType: "NORMAL",
        labelName: "车辆",
        labelColor: null,
        toolBinding: null,
        attributes: [
          {
            attributeId: 2,
            attributeName: "运动",
            attributeDescription: null,
            sortOrder: 1,
            config: { defaultValue: false },
          },
          {
            attributeId: 3,
            attributeName: "速度",
            attributeDescription: null,
            sortOrder: 2,
            config: { defaultValue: 0 },
          },
        ],
      },
    ];
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    expect(session.prepareCreation(100, 1, "first")).toMatchObject({
      name: "车辆1",
      labelAttributes: { "2": false, "3": 0 },
    });
    session.replaceFrame(100, [{ ...draft("first"), name: "车辆1" }]);
    expect(session.prepareCreation(100, 1, "second").name).toBe("车辆2");
  });

  it("创建名称按当前帧同标签数量递增，不受已有对象重命名和其他标签影响", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValue(
      result(100, [
        { ...object(8, "HUMAN"), name: "前车" },
        { ...object(9, "HUMAN"), name: "行人", labelId: 2 },
      ]),
    );
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    expect(session.prepareCreation(100, 1, "new").name).toBe("测试2");
  });

  it("创建计数使用当前有效草稿，已改名人工对象和模型删除不重复计数", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValue(
      result(100, [
        { ...object(8, "HUMAN"), name: "测试1" },
        { ...object(9, "MODEL"), name: "测试2" },
      ]),
    );
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    session.replaceFrame(100, [
      { ...draft("existing"), id: 8, name: "已重命名" },
    ]);
    expect(session.prepareCreation(100, 1, "new").name).toBe("测试2");
  });

  it("创建名称从数量加一开始避重，删除人工对象后按剩余数量命名", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValue(
      result(100, [
        { ...object(8, "HUMAN"), name: "测试3" },
        { ...object(9, "HUMAN"), name: "自定义名称" },
      ]),
    );
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    expect(session.prepareCreation(100, 1, "first").name).toBe("测试4");
    session.replaceFrame(100, [{ ...draft("existing"), id: 8, name: "测试3" }]);
    expect(session.prepareCreation(100, 1, "second").name).toBe("测试2");
  });

  it("公共检验提示必填和未知标签，false、0和多选可正常通过", async () => {
    const { api, session } = fixture();
    const config = await api.getLabelConfig(1);
    config.labels[0]!.attributes = [
      {
        attributeId: 1,
        attributeName: "布尔",
        attributeDescription: null,
        sortOrder: 1,
        config: { valueType: "BOOLEAN", required: true },
      },
      {
        attributeId: 2,
        attributeName: "数值",
        attributeDescription: null,
        sortOrder: 2,
        config: { valueType: "NUMBER", required: true },
      },
      {
        attributeId: 3,
        attributeName: "枚举",
        attributeDescription: null,
        sortOrder: 3,
        config: {
          valueType: "ENUM",
          multiple: true,
          constraint: { options: [{ value: "a", label: "A" }] },
        },
      },
    ];
    await session.loadItem(1, 10);
    api.queryAnnotations.mockResolvedValueOnce({
      ...result(),
      FRAME: [
        { frameId: 100, objects: [] },
        { frameId: 101, objects: [] },
      ],
    });
    await session.queryFrames(1, 10, [100, 101]);
    session.replaceFrame(100, [draft()]);
    expect(await session.validate()).toMatchObject({
      valid: false,
      errors: [{ attributeId: "1" }, { attributeId: "2" }],
    });
    expect(api.saveAnnotations).not.toHaveBeenCalled();
    session.replaceFrame(100, [
      { ...draft(), labelAttributes: { "1": false, "2": 0, "3": ["a"] } },
    ]);
    expect(await session.validate()).toEqual({ valid: true, errors: [] });
    session.replaceFrame(100, [{ ...draft(), labelId: 999 }]);
    expect(await session.validate()).toMatchObject({
      valid: false,
      errors: [{ labelId: 999, message: "对象标签不存在" }],
    });
  });

  it("公共校验保留对象名称、追踪 ID 和后端 ID，展示与定位身份分离", async () => {
    const { api, session } = fixture();
    const config = await api.getLabelConfig(1);
    config.labels[0]!.attributes = [
      {
        attributeId: 1,
        attributeName: "必填",
        attributeDescription: null,
        sortOrder: 1,
        config: { valueType: "TEXT", required: true },
      },
    ];
    await session.loadItem(1, 10);
    api.queryAnnotations.mockImplementation(async (_taskId, _itemId, query) =>
      query?.scope.frameIds?.[0] === 101
        ? { ...result(101), FRAME: [{ frameId: 101, objects: [] }] }
        : result(100, [
            {
              ...object(8, "HUMAN"),
              name: "前车",
              trackId: "track-8",
              labelAttributes: { required: "" },
            },
          ]),
    );
    await session.queryFrames(1, 10, [100]);
    const validation = await session.validate();
    expect(validation.errors[0]).toMatchObject({
      frontId: "8",
      objectId: 8,
      objectName: "前车",
      trackId: "track-8",
    });
  });

  it("拒绝同一后端对象以多个前端身份重复保存", async () => {
    const { api, session } = fixture();
    api.queryAnnotations.mockResolvedValue(result(100, [saved()]));
    await session.loadItem(1, 10);
    await session.queryFrames(1, 10, [100]);
    expect(() =>
      session.replaceFrame(100, [
        { ...draft(), id: 8 },
        { ...draft("another"), id: 8 },
      ]),
    ).toThrow("重复");
  });
});

/** 全局属性与帧结果共用查询，但保存可以不修改任何帧。 */
async function globalFixture(
  initial: ScenarioIframeGlobalLabelAttribute[] | null = null,
) {
  const context = fixture();
  const config = await context.api.getLabelConfig(1);
  config.labels = [
    {
      labelId: 9,
      labelType: "GLOBAL",
      labelName: "天气",
      labelColor: null,
      toolBinding: null,
      attributes: ["1", "2"].map((id) => ({
        attributeId: Number(id),
        attributeName: id,
        config: {},
        attributeDescription: null,
        sortOrder: Number(id),
      })),
    },
  ];
  context.api.queryAnnotations.mockResolvedValue({
    ...result(),
    GLOBAL: initial ?? [],
  });
  await context.session.loadItem(1, 10);
  await context.session.queryFrames(1, 10, [100]);
  return context;
}

/** 服务端全局结果保留真实主键与名称。 */
function globalRecord(
  value: boolean | number | null = false,
): ScenarioIframeGlobalLabelAttribute {
  return {
    id: 90,
    labelId: 9,
    name: "已保存天气",
    labelAttributes: { "1": value, "2": [] },
  };
}

describe("公共业务会话全局属性保存", () => {
  it.each([undefined, null, 91])(
    "全局回读 ID 为 %s 时按属性确认保存，后续编辑沿用回读记录且可切样本",
    async (id) => {
      const { api, session } = await globalFixture([globalRecord()]);
      session.setGlobalLabelAttribute(9, "1", 0);
      const received = { ...globalRecord(0), id };
      api.queryAnnotations.mockResolvedValue({
        ...result(),
        GLOBAL: [received],
      });
      await session.save([]);
      expect(session.getSnapshot()).toMatchObject({
        globalAttributesDirty: false,
        pendingGlobalIdentity: false,
        GLOBAL: [received],
      });
      session.setGlobalLabelAttribute(9, "1", null);
      api.queryAnnotations.mockResolvedValue({
        ...result(),
        GLOBAL: [{ ...received, labelAttributes: { "1": null, "2": [] } }],
      });
      await session.save([]);
      expect(api.saveAnnotations.mock.calls[1]?.[2]).toMatchObject({
        GLOBAL: [
          {
            ...(id != null ? { id } : { frontId: "global:9" }),
            reviewAction: "ADD",
            labelAttributes: { "1": null, "2": [] },
          },
        ],
      });
      await session.loadItem(1, 20);
      expect(session.getSnapshot().itemId).toBe(20);
    },
  );

  it("回读旧值不能伪装保存成功，恢复时只查询并保留后续新输入", async () => {
    const { api, session } = await globalFixture([globalRecord()]);
    session.setGlobalLabelAttribute(9, "1", 0);
    await expect(session.save([])).rejects.toThrow();
    expect(session.getSnapshot()).toMatchObject({
      globalAttributesDirty: true,
      pendingGlobalIdentity: true,
    });
    session.setGlobalLabelAttribute(9, "1", null);
    const nextWrite = deferred<boolean>();
    api.saveAnnotations.mockReturnValueOnce(nextWrite.promise);
    api.queryAnnotations.mockResolvedValueOnce({
      ...result(),
      GLOBAL: [{ ...globalRecord(0), id: null }],
    });
    const retry = session.save([]);
    await vi.waitFor(() =>
      expect(api.saveAnnotations).toHaveBeenCalledTimes(2),
    );
    expect(api.saveAnnotations.mock.calls[1]?.[2]).toMatchObject({
      GLOBAL: [{ frontId: "global:9", labelAttributes: { "1": null } }],
    });
    api.queryAnnotations.mockResolvedValueOnce({
      ...result(),
      GLOBAL: [{ ...globalRecord(null), id: null }],
    });
    nextWrite.resolve(true);
    await retry;
    expect(session.getSnapshot()).toMatchObject({
      globalAttributesDirty: false,
      pendingGlobalIdentity: false,
    });
  });

  it("仅全局编辑发送空帧数组，回读身份后再编辑不重复新增，保留未改记录", async () => {
    const untouched = {
      id: 80,
      labelId: 8,
      name: "保留",
      labelAttributes: { value: null },
    };
    const { api, session } = await globalFixture([untouched]);
    session.setGlobalLabelAttribute(9, "1", false);
    session.setGlobalLabelAttribute(9, "2", []);
    api.queryAnnotations.mockResolvedValue({
      ...result(),
      GLOBAL: [untouched, globalRecord()],
    });
    const first = await session.save([]);
    expect(api.saveAnnotations.mock.calls[0]?.[2]).toMatchObject({
      GLOBAL: [
        untouched,
        { name: "天气", labelId: 9, labelAttributes: { "1": false, "2": [] } },
      ],
    });
    expect(first.globalAttributesDirty).toBe(false);
    expect(session.getSnapshot().pendingGlobalIdentity).toBe(false);
    session.setGlobalLabelAttribute(9, "1", 0);
    api.queryAnnotations.mockResolvedValue({
      ...result(),
      GLOBAL: [untouched, globalRecord(0)],
    });
    await session.save();
    expect(api.saveAnnotations.mock.calls[1]?.[2]).toMatchObject({
      GLOBAL: [
        untouched,
        { id: 90, name: "已保存天气", labelAttributes: { "1": 0, "2": [] } },
      ],
    });
  });

  it("未加载全局结果或帧时拒绝编辑，未知标签和字段不能加入保存", async () => {
    const { session } = fixture();
    await session.loadItem(1, 10);
    expect(() => session.setGlobalLabelAttribute(9, "1", false)).toThrow();
    const loaded = await globalFixture();
    expect(() =>
      loaded.session.setGlobalLabelAttribute(99, "1", false),
    ).toThrow();
    expect(() =>
      loaded.session.setGlobalLabelAttribute(9, "99", false),
    ).toThrow();
  });

  it("保存失败保留全局草稿，回读失败重试只查询且阻止切换", async () => {
    const { api, session } = await globalFixture();
    session.setGlobalLabelAttribute(9, "1", false);
    session.setGlobalLabelAttribute(9, "2", []);
    api.saveAnnotations.mockResolvedValueOnce(false);
    await expect(session.save()).rejects.toThrow();
    api.queryAnnotations.mockRejectedValueOnce(new Error("全局回读失败"));
    await expect(session.save()).rejects.toThrow("全局回读失败");
    expect(session.getSnapshot()).toMatchObject({
      globalAttributesDirty: true,
      pendingGlobalIdentity: true,
    });
    await expect(session.loadItem(1, 20)).rejects.toThrow();
    await expect(session.loadTask(2)).rejects.toThrow();
    api.queryAnnotations.mockResolvedValue({
      ...result(),
      GLOBAL: [globalRecord()],
    });
    await session.save([]);
    expect(api.saveAnnotations).toHaveBeenCalledTimes(2);
    expect(session.getSnapshot()).toMatchObject({
      globalAttributesDirty: false,
      pendingGlobalIdentity: false,
    });
  });

  it("回读缺失全局记录时保留待同步状态", async () => {
    const { api, session } = await globalFixture();
    session.setGlobalLabelAttribute(9, "1", false);
    session.setGlobalLabelAttribute(9, "2", []);
    await expect(session.save()).rejects.toThrow();
    expect(session.getSnapshot().pendingGlobalIdentity).toBe(true);
    api.queryAnnotations.mockResolvedValue({
      ...result(),
      GLOBAL: [globalRecord()],
    });
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
  });

  it("保存期间新增输入保留草稿并补全真实 ID，普通帧迟到响应不覆盖已保存值", async () => {
    const { api, session } = await globalFixture();
    const late = deferred<ScenarioIframeAnnotationsResult>();
    api.queryAnnotations.mockReturnValueOnce(late.promise);
    const reading = session.queryFrames(1, 10, [101]);
    session.setGlobalLabelAttribute(9, "1", false);
    session.setGlobalLabelAttribute(9, "2", []);
    const pending = deferred<ScenarioIframeAnnotationsResult>();
    api.queryAnnotations.mockReturnValueOnce(pending.promise);
    const saving = session.save();
    await Promise.resolve();
    session.setGlobalLabelAttribute(9, "1", 0);
    pending.resolve({ ...result(), GLOBAL: [globalRecord()] });
    expect((await saving).globalAttributesDirty).toBe(true);
    expect(session.getSnapshot().GLOBAL).toEqual([
      { ...globalRecord(0), name: "天气" },
    ]);
    api.queryAnnotations.mockResolvedValue({
      ...result(),
      GLOBAL: [globalRecord(0)],
    });
    await session.save();
    late.resolve({ ...result(101), GLOBAL: [] });
    await reading;
    expect(session.getSnapshot().GLOBAL).toEqual([globalRecord(0)]);
  });

  it("全局与人工帧在同一次请求保存，联合回读不重复写入", async () => {
    const { api, session } = await globalFixture([globalRecord()]);
    session.setGlobalLabelAttribute(9, "1", null);
    session.replaceFrame(100, [draft()]);
    api.queryAnnotations.mockRejectedValueOnce(new Error("联合回读失败"));
    await expect(session.save()).rejects.toThrow();
    api.queryAnnotations.mockResolvedValue({
      ...result(100, [saved()]),
      GLOBAL: [globalRecord(null)],
    });
    await session.save();
    expect(api.saveAnnotations).toHaveBeenCalledTimes(1);
    expect(api.saveAnnotations.mock.calls[0]?.[2]).toMatchObject({
      FRAME: [{ frameId: 100 }],
      GLOBAL: [globalRecord(null)],
    });
    expect(session.getSnapshot()).toMatchObject({
      dirtyFrameIds: [],
      globalAttributesDirty: false,
    });
  });

  it("提交期间新全局修改阻止提交，切样本加载期间新增全局草稿阻止切换", async () => {
    const { api, session } = await globalFixture([globalRecord()]);
    const frames =
      deferred<Awaited<ReturnType<ScenarioBusinessApi["getFrames"]>>>();
    api.getFrames.mockReturnValueOnce(frames.promise);
    const switching = session.loadItem(1, 20);
    const rejected = expect(switching).rejects.toThrow();
    session.setGlobalLabelAttribute(9, "1", true);
    frames.resolve({
      pageNo: 1,
      pageSize: 1,
      total: 1,
      list: [{ frameId: 200, frameKey: "c", sequenceNo: 1, timestamp: 0 }],
    });
    await rejected;
    expect(session.getSnapshot().itemId).toBe(10);
    api.queryAnnotations.mockResolvedValueOnce({
      ...result(101),
      GLOBAL: [globalRecord()],
    });
    api.saveAnnotations.mockImplementationOnce(async () => {
      session.setGlobalLabelAttribute(9, "1", 0);
      return true;
    });
    api.queryAnnotations.mockResolvedValueOnce({
      ...result(),
      GLOBAL: [globalRecord(true)],
    });
    await expect(session.submit()).rejects.toThrow("仍有未保存编辑");
    expect(api.submitSample).not.toHaveBeenCalled();
  });
});
