import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { expect, it } from "vitest";

/** 在独立 JS 上下文执行历史工作台业务逻辑，避免依赖子应用构建环境。 */
function loadStore() {
  const source = readFileSync(
    "point-cloud-designer/src/common/demoStore.ts",
    "utf8",
  );
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const exports: Record<string, (...args: unknown[]) => unknown> = {};
  runInNewContext(output, {
    exports,
    localStorage: {
      getItem: () => {
        throw new Error("Persistence forbidden");
      },
      setItem: () => {
        throw new Error("Persistence forbidden");
      },
      removeItem: () => {
        throw new Error("Persistence forbidden");
      },
    },
  });
  return exports;
}
it("点云标注仅保存当前页面会话并按样本隔离", () => {
  const store = loadStore();
  store.setActiveClipId!("clip-a");
  store.saveLocalAnnotations!({ objects: ["car"] });
  expect(store.loadLocalAnnotations!()).toEqual({ objects: ["car"] });
  store.setActiveClipId!("clip-b");
  expect(store.loadLocalAnnotations!()).toBeNull();
  expect(loadStore().loadLocalAnnotations!()).toBeNull();
});
it("历史 execute 和 readOnly 参数始终进入本地设计流程", () => {
  const source = readFileSync(
    "point-cloud-designer/src/hook/useFlow.ts",
    "utf8",
  );
  const tree = ts.createSourceFile(
    "useFlow.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const node = tree.statements.find(
    (entry): entry is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(entry) && entry.name?.text === "getMode",
  )!;
  const output = ts.transpileModule(node.getText(tree), {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const getMode = runInNewContext(`${output}\ngetMode`) as (
    query: Record<string, string>,
  ) => string;
  expect(getMode({ type: "execute" })).toBe("demo");
  expect(getMode({ type: "readOnly" })).toBe("demo");
});
