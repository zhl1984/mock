import { describe, expect, it } from "vitest";
import { resolveSampleImageUrl } from "./utils";

describe("数据集图片地址", () => {
  it("Vite设计原图与构建资源不拼接后端API地址", () => {
    expect(
      resolveSampleImageUrl(
        "/src/assets/image-annotation-samples/sample-1.png",
        "/api",
      ),
    ).toBe("/src/assets/image-annotation-samples/sample-1.png");
    expect(resolveSampleImageUrl("/assets/sample-1.abc.png", "/api")).toBe(
      "/assets/sample-1.abc.png",
    );
  });
  it("普通接口图片仍按原规则拼接，绝对地址保持", () => {
    expect(resolveSampleImageUrl("/files/a.jpg", "/api")).toBe(
      "/api/files/a.jpg",
    );
    expect(resolveSampleImageUrl("/api/files/a.jpg", "/api")).toBe(
      "/api/files/a.jpg",
    );
    expect(resolveSampleImageUrl("https://images.example/a.jpg", "/api")).toBe(
      "https://images.example/a.jpg",
    );
    expect(resolveSampleImageUrl(null, "/api")).toBe("");
  });
});
