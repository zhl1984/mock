import { expect, it } from "vitest";
import { inspectSource } from "./verify-local-api.mjs";
/** 网络审计不被注释误报，并阻止独立客户端和浏览器传输重新进入。 */
it("检查运行时代码而非字符串或注释", () => {
  expect(
    inspectSource(
      '// fetch("/api")\nconst note="fetch()";',
      "src/api/sample.ts",
    ),
  ).toEqual([]);
  expect(inspectSource('fetch("/api")', "src/api/sample.ts")).toHaveLength(1);
  expect(
    inspectSource(
      'import axios from "axios"; new WebSocket("wss://service")',
      "src/api/sample.ts",
    ),
  ).toHaveLength(2);
  expect(
    inspectSource('window.fetch("/api")', "src/views/sample.vue.ts"),
  ).toHaveLength(1);
  expect(
    inspectSource('fetch("/media/a.jpg")', "src/mock/shared/static-assets.ts"),
  ).toEqual([]);
});
