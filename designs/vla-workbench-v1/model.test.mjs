import test from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  template,
  deepCopy,
  issuesForSegment,
  allIssues,
  time,
} from "./model.mjs";

test("已完成的示例片段通过校验，但未确认片段阻断提交", () => {
  const m = deepCopy(seed);
  assert.deepEqual(issuesForSegment(m.segments[0], m), []);
  assert.ok(
    allIssues(m).some((i) => i.segment === "A02" && i.field === "reason"),
  );
  assert.ok(allIssues(m).some((i) => i.field === "confirmed"));
});
test("决策证据晚于观察截止时刻必须被定位为证据问题", () => {
  const m = deepCopy(seed);
  m.segments[0].evidence[0].time = 1800;
  assert.ok(
    issuesForSegment(m.segments[0], m).some(
      (i) => i.field === "evidence" && i.step === "evidence",
    ),
  );
});
test("相交片段必须提示冲突，边界后1毫秒的片段保持合法", () => {
  const m = deepCopy(seed);
  m.segments[1].start = 2001;
  assert.ok(
    !issuesForSegment(m.segments[0], m).some((i) => i.field === "range"),
  );
  m.segments[1].start = 1999;
  assert.ok(
    issuesForSegment(m.segments[0], m).some((i) => i.field === "range"),
  );
});
test("移除当前片段引用不会影响其他片段的共享对象", () => {
  const m = deepCopy(seed);
  m.segments[1].objects = m.segments[1].objects.filter((id) => id !== "T01");
  assert.deepEqual(m.segments[0].objects, ["T01"]);
  assert.ok(m.objects.some((o) => o.id === "T01" && o.frames.length === 2));
});
test("对象必填属性按其模板标签校验，明确的无法判断为有效选择", () => {
  const m = deepCopy(seed);
  delete m.objects[0].attributes.visibility;
  assert.ok(
    issuesForSegment(m.segments[0], m).some((i) => i.field === "objects"),
  );
  m.objects[0].attributes.visibility = "无法判断";
  assert.ok(
    !issuesForSegment(m.segments[0], m).some((i) => i.field === "objects"),
  );
});
test("补充问答不能只有问题，也不能引用截止时间之后的观察时刻", () => {
  const m = deepCopy(seed);
  m.segments[0].qa = [{ question: "白色车辆在哪里？", answer: "", time: 1500 }];
  assert.ok(issuesForSegment(m.segments[0], m).some((i) => i.field === "qa"));
  m.segments[0].qa[0].answer = "左前方";
  m.segments[0].qa[0].time = 1800;
  assert.ok(issuesForSegment(m.segments[0], m).some((i) => i.field === "qa"));
});
test("整段环境必填项参与提交校验", () => {
  const m = deepCopy(seed);
  m.context.goal = "";
  assert.ok(
    allIssues(m).some((i) => i.step === "episode" && i.field === "goal"),
  );
});
test("驾驶示例配置保留原有标签模板结构且不写入动作流假值", () => {
  assert.deepEqual(
    Object.keys(template).sort(),
    [
      "name",
      "labels",
      "globalLabels",
      "modelMatchingEnabled",
      "modelLabelMatches",
    ].sort(),
  );
  for (const l of [...template.labels, ...template.globalLabels])
    for (const a of l.attributes) {
      assert.ok(
        ["text", "enum", "number", "boolean", "date", "json"].includes(a.type),
      );
      assert.equal(typeof a.required, "boolean");
      assert.ok(Array.isArray(a.children));
    }
  assert.equal(seed.actionStream, undefined);
  assert.equal(time(2001), "00:02.001");
});
