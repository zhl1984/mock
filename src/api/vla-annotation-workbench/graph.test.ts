import { describe, expect, it } from "vitest";
import seed from "@/mock/fixtures/vla-annotation-PJLOCAL9009-project-task-1-8332b849.json";
import { allIssues } from "../../../designs/vla-workbench-v2/model.mjs";
import { isVlaTask } from "./index";
import type { VlaTask } from "./types";
if (!isVlaTask(seed)) throw new Error("Invalid VLA fixture");
const task: VlaTask = seed;
describe("DriveLM演示问答关系校验", () => {
  it("第一条完整通过，第二条仅末片段有阻断项", () => {
    expect(
      task.samples.map(
        (s) => allIssues(s).filter((i) => i.level === "error").length === 0,
      ),
    ).toEqual([true, false]);
  });
  it("缺失预测类问答、悬空引用和循环依赖都不能确认", () => {
    const model = structuredClone(task.samples[0]);
    model.segments[0].qa = model.segments[0].qa.filter(
      (q) => q.kind !== "预测问答",
    );
    expect(allIssues(model).some((i) => i.message.includes("预测问答"))).toBe(
      true,
    );
    model.segments[0].qa[0].dependsOn = [model.segments[0].qa[1].id];
    expect(allIssues(model).some((i) => i.message.includes("循环"))).toBe(true);
    model.segments[0].qa[0].dependsOn = ["missing"];
    expect(allIssues(model).some((i) => i.message.includes("不存在"))).toBe(
      true,
    );
  });
});
