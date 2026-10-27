import { describe, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "./scenario";

describe("质检问题保存编排", () => {
  it("逐条保存回执 data，全部成功后返回 true", async () => {
    const client = new ScenarioMessageClient({
      log: false,
      params: { taskId: "qc-task" },
    });
    try {
      const issues = [
        { issueLevel: "MUST_FIX", description: "问题一" },
        { issueLevel: "SUGGESTION", description: "问题二" },
      ];
      vi.spyOn(client, "collectData").mockResolvedValue(
        issues.map((data, iframeId) => ({
          iframeId,
          platformType: "qc",
          status: true,
          message: "",
          data,
        })),
      );
      const save = vi
        .spyOn(client.api, "saveQualityIssue")
        .mockResolvedValueOnce(11)
        .mockResolvedValueOnce(12);
      await expect(client.saveQualityIssue()).resolves.toBe(true);
      expect(save).toHaveBeenNthCalledWith(1, "qc-task", issues[0]);
      expect(save).toHaveBeenNthCalledWith(2, "qc-task", issues[1]);
    } finally {
      client.destroy();
    }
  });

  it("先校验全部回执；保存异常后不继续且原样抛出", async () => {
    const client = new ScenarioMessageClient({ log: false });
    try {
      const entry = {
        iframeId: 0,
        platformType: "qc" as const,
        status: true,
        message: "",
        data: {},
      };
      const collect = vi
        .spyOn(client, "collectData")
        .mockResolvedValue([
          entry,
          { ...entry, status: false, message: "未填写" },
        ]);
      const error = new Error("保存失败");
      const save = vi
        .spyOn(client.api, "saveQualityIssue")
        .mockRejectedValue(error);
      await expect(client.saveQualityIssue()).rejects.toThrow("未填写");
      expect(save).not.toHaveBeenCalled();
      collect.mockResolvedValue([entry, entry]);
      await expect(client.saveQualityIssue()).rejects.toBe(error);
      expect(save).toHaveBeenCalledTimes(1);
      collect.mockResolvedValue([]);
      await expect(client.saveQualityIssue()).resolves.toBe(true);
    } finally {
      client.destroy();
    }
  });
});
