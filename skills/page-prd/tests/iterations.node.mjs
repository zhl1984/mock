import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readIterations,
  requirementUnits,
  updateIterations,
} from "../assets/integration-source/designs/prd-review-v1/iterations.mjs";

test("主动新增加粗调整当前迭代归属，已有粗体和去除粗体不误迁移", () => {
  const baseline = updateIterations("", "# 示例\n\n旧内容\n", "v0.8");
  const changed = updateIterations(
    baseline,
    "# 示例\n\n**旧内容**\n",
    "v0.9.1",
  );
  const current = readIterations(changed);
  const key = requirementUnits(current.body)[0].key;
  assert.equal(current.owners[key], "v0.9.1");
  assert.equal(
    readIterations(updateIterations(changed, current.body, "v0.8")).owners[key],
    "v0.9.1",
  );
  assert.equal(
    readIterations(updateIterations(changed, "# 示例\n\n旧内容\n", "v0.8"))
      .owners[key],
    "v0.9.1",
  );
});

test("明确的单一迭代不新增其他旧版本，格式变化不影响既有归属", () => {
  const text = updateIterations("", "# 示例\n\n仅本轮新增功能\n", "v0.9.1");
  const data = readIterations(text);
  assert.deepEqual(data.iterations, ["v0.9.1"]);
  assert.ok(Object.values(data.owners).every((value) => value === "v0.9.1"));
  const updated = readIterations(
    updateIterations(text, "# 示例\n\n仅本轮新增功能\n\n", "v0.9.1"),
  );
  assert.deepEqual(updated.iterations, ["v0.9.1"]);
});
