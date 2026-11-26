import { describe, expect, it } from "vitest";
import {
  createObjectName,
  createObjectUuid,
  parseScenarioParams,
} from "./utils";

describe("scenario URL task context", () => {
  it("解析平台路径、query 和显式配置，按优先级覆盖并忽略无关 query", () => {
    expect(
      parseScenarioParams(
        "/scenario-iframe/health/task%201/item%202?taskId=query&mode=quality&token=hidden",
        { itemId: "configured" },
      ),
    ).toEqual({ taskId: "query", itemId: "configured", mode: "quality" });
  });
  it("不猜测外部场景路径，缺失字段保持缺失", () => {
    expect(parseScenarioParams("/?taskMode=QUALITY&itemMode=0")).toEqual({
      taskMode: "QUALITY",
      itemMode: "0",
    });
    expect(parseScenarioParams("/?itemMode=1")).toEqual({ itemMode: "1" });
    expect(parseScenarioParams("/?taskMode=unknown&itemMode=")).toEqual({});
    expect(parseScenarioParams("/external/task/item?mode=view")).toEqual({
      mode: "view",
    });
  });
});

describe("scenario object helpers", () => {
  it("generates an object UUID", () => {
    expect(createObjectUuid()).toMatch(/^object-|^[0-9a-f-]{36}$/);
  });

  it("uses the next number from matching objects in the active label", () => {
    const objects = [
      { label: "车辆1", labelKey: 1 },
      { label: "车辆8", labelKey: 1 },
      { label: "车辆100", labelKey: 2 },
      { label: "车辆x", labelKey: 1 },
    ];
    expect(createObjectName("车辆", objects, 1)).toBe("车辆9");
    expect(createObjectName("人物", objects, 1)).toBe("人物1");
    expect(createObjectName("A.", [{ label: "A.2", labelKey: 1 }], 1)).toBe(
      "A.3",
    );
  });
});
