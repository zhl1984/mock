import { describe, expect, it, vi } from "vitest";
import {
  getAnnotationDesignerListApi,
  getAnnotationTypePageApi,
} from "./development-config";
import { getModelConfigPageApi, getModelConfigDetailApi } from "./model-config";
import { getLabelDetailApi } from "./label";
import { getQualityPlanListApi } from "./quality-plan";
import { getScenarioListApi } from "./scenario";
import { getRuleListApi } from "./rule";

// 配置演示须以本地模块提供完整样例，任何传输途径都应令测试失败。
vi.mock("./http", () => {
  throw new Error("Configuration APIs must not import HTTP");
});

describe("UI 配置样例", () => {
  it("关联的设计器可查，标注类型包含第二页", async () => {
    const page = await getAnnotationTypePageApi({ pageNo: 2, pageSize: 20 });
    const designers = await getAnnotationDesignerListApi();
    expect(page.total).toBeGreaterThan(20);
    expect(page.list.length).toBeGreaterThan(0);
    expect(
      page.list.every((row) =>
        designers.some((designer) => designer.designerId === row.designerId),
      ),
    ).toBe(true);
  });

  it("模型先筛选再分页，且输出标签关联有效", async () => {
    const page = await getModelConfigPageApi({
      selfIterationEnabled: true,
      pageSize: 2,
    });
    expect(page.total).toBeGreaterThan(2);
    for (const row of page.list) {
      expect(row.selfIterationEnabled).toBe(true);
      expect(await getModelConfigDetailApi(row.modelId)).toEqual(row);
      for (const label of row.labels) {
        expect((await getLabelDetailApi(label.platformLabelId)).id).toBe(
          label.platformLabelId,
        );
      }
    }
  });

  it("场景沿用自动驾驶样例，规则和质检方案有多页样例", async () => {
    const scenarios = await getScenarioListApi({ keyword: "自动驾驶" });
    expect(scenarios.list.find((scene) => scene.sceneId === 1)).toBeDefined();
    expect((await getRuleListApi({ pageSize: 20 })).data.total).toBeGreaterThan(
      20,
    );
    expect((await getQualityPlanListApi()).total).toBeGreaterThan(20);
  });
});
