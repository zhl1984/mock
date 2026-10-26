import { describe, expect, it } from "vitest";
import { hasPagePrd } from "./routes";

describe("配置及模型原地址PRD绑定", () => {
  it.each(["label-management", "quality-plan", "model-config"])(
    "%s 列表及三个子页均绑定，未知子页保持未登记",
    (modulePath) => {
      for (const suffix of ["", "/create", "/1", "/1/edit"])
        expect(hasPagePrd(`/${modulePath}${suffix}`)).toBe(true);
      expect(hasPagePrd(`/${modulePath}/1/unknown`)).toBe(false);
    },
  );
});
