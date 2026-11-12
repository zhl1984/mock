import { describe, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "./scenario";

describe("暂存标注真实接口编排", () => {
  it("独立分区直接合并，空分区保留且不补未参与的 FRAME", async () => {
    const client = new ScenarioMessageClient({
      log: false,
      params: { taskId: "1", itemId: "2" },
    });
    try {
      vi.spyOn(client, "collectData").mockResolvedValue([
        {
          iframeId: 0,
          platformType: "label",
          status: true,
          message: "",
          data: { GLOBAL: [] },
        },
        {
          iframeId: 1,
          platformType: "object",
          status: true,
          message: "",
          data: { SEGMENT: [] },
        },
      ]);
      const save = vi
        .spyOn(client.api, "saveAnnotations")
        .mockResolvedValue(true);
      await client.saveAnnotations();
      expect(save).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
        GLOBAL: [],
        SEGMENT: [],
      });
    } finally {
      client.destroy();
    }
  });
  it("提交只收集一次，保存成功后才提交样本，并使用同一任务上下文", async () => {
    const client = new ScenarioMessageClient({
      log: false,
      params: { taskId: "150", itemId: "112" },
    });
    try {
      const data = [
        {
          iframeId: 0,
          platformType: "label" as const,
          status: true,
          message: "",
          data: { FRAME: [{ frameId: 1, objects: [] }] },
        },
      ];
      data.push({
        ...data[0]!,
        iframeId: 1,
        data: { FRAME: [{ frameId: 2, objects: [] }] },
      });
      const collect = vi.spyOn(client, "collectData").mockResolvedValue(data);
      const save = vi
        .spyOn(client.api, "saveAnnotations")
        .mockResolvedValue(true);
      const submit = vi.spyOn(client.api, "submitSample").mockResolvedValue();
      await expect(
        client.submitAnnotations({ itemId: "113" }),
      ).resolves.toBeUndefined();
      expect(collect).toHaveBeenCalledExactlyOnceWith("annotation-submit");
      expect(save).toHaveBeenCalledExactlyOnceWith("150", "113", {
        FRAME: data.flatMap((result) => result.data.FRAME),
      });
      expect(submit).toHaveBeenCalledExactlyOnceWith("150", "113");
      expect(save.mock.invocationCallOrder[0]).toBeLessThan(
        submit.mock.invocationCallOrder[0]!,
      );
    } finally {
      client.destroy();
    }
  });

  it("保存返回 false 或抛错时不提交，提交失败也向外抛出", async () => {
    const client = new ScenarioMessageClient({ log: false });
    try {
      vi.spyOn(client, "collectData").mockResolvedValue([]);
      const save = vi
        .spyOn(client.api, "saveAnnotations")
        .mockResolvedValue(false);
      const submit = vi.spyOn(client.api, "submitSample").mockResolvedValue();
      await expect(client.submitAnnotations()).rejects.toThrow(
        "Save annotations failed",
      );
      expect(submit).not.toHaveBeenCalled();
      const error = new Error("request failed");
      save.mockRejectedValueOnce(error);
      await expect(client.submitAnnotations()).rejects.toBe(error);
      expect(submit).not.toHaveBeenCalled();
      save.mockResolvedValue(true);
      submit.mockRejectedValueOnce(error);
      await expect(client.submitAnnotations()).rejects.toBe(error);
    } finally {
      client.destroy();
    }
  });
  it("提取并合并各回执帧数据，暂存不阻止未完成标注", async () => {
    const client = new ScenarioMessageClient({
      log: false,
      params: { taskId: "150", itemId: "112" },
    });
    try {
      const data = [
        {
          iframeId: 0,
          platformType: "label" as const,
          status: false,
          message: "未填写",
          data: { FRAME: [{ frameId: 1, objects: [] }] },
        },
      ];
      data.push({
        ...data[0]!,
        iframeId: 1,
        data: { FRAME: [{ frameId: 2, objects: [] }] },
      });
      const collect = vi.spyOn(client, "collectData").mockResolvedValue(data);
      const save = vi
        .spyOn(client.api, "saveAnnotations")
        .mockResolvedValue(false);
      await expect(client.saveAnnotations({ itemId: "113" })).resolves.toBe(
        false,
      );
      expect(collect).toHaveBeenCalledExactlyOnceWith("annotation-draft");
      expect(save).toHaveBeenCalledExactlyOnceWith("150", "113", {
        FRAME: data.flatMap((result) => result.data.FRAME),
      });
      expect(client.params.itemId).toBe("112");
    } finally {
      client.destroy();
    }
  });

  it("把各回执里的全局标签并进同一次保存", async () => {
    const client = new ScenarioMessageClient({
      log: false,
      params: { taskId: "150", itemId: "112" },
    });
    try {
      const GLOBAL = [
        {
          id: 1,
          name: "主题",
          labelId: 60,
          labelAttributes: { "10": "abc", "12": 1 },
        },
      ];
      vi.spyOn(client, "collectData").mockResolvedValue([
        {
          iframeId: 0,
          platformType: "label",
          status: true,
          message: "",
          data: {
            FRAME: [{ frameId: 1, objects: [] }],
            GLOBAL,
          },
        },
      ]);
      const save = vi
        .spyOn(client.api, "saveAnnotations")
        .mockResolvedValue(true);
      await expect(client.saveAnnotations()).resolves.toBe(true);
      expect(save).toHaveBeenCalledExactlyOnceWith("150", "112", {
        FRAME: [{ frameId: 1, objects: [] }],
        GLOBAL,
      });
    } finally {
      client.destroy();
    }
  });

  it("收集失败不保存，保存失败原样向外抛出", async () => {
    const client = new ScenarioMessageClient({ log: false });
    try {
      const error = new Error("保存失败");
      const collect = vi
        .spyOn(client, "collectData")
        .mockRejectedValueOnce(error);
      const save = vi
        .spyOn(client.api, "saveAnnotations")
        .mockRejectedValue(error);
      await expect(client.saveAnnotations()).rejects.toBe(error);
      expect(save).not.toHaveBeenCalled();
      collect.mockResolvedValue([]);
      await expect(client.saveAnnotations()).rejects.toBe(error);
    } finally {
      client.destroy();
    }
  });
});
