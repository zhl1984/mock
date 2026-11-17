import type { ProjectTaskRow } from "@/views/task-management/project-task-mock";
import { getLlmProject, requiredReviewSamples } from "./index";
import type { LlmImageProject } from "./types";
import { llmText } from "./messages";

/** 标注及每级质检使用独立行；所有数量来源于该任务真实成员。 */
export function projectToLlmTaskRows(
  project: LlmImageProject,
): ProjectTaskRow[] {
  return project.tasks.flatMap((task) => {
    const total = task.samples.length,
      generated = task.samples.filter((s) => s.status === "generated").length;
    const annotation: ProjectTaskRow = {
      id: task.annotationTaskId,
      taskName: project.projectName + " · " + task.name,
      type: "annotation",
      status:
        task.status === "rework"
          ? "running"
          : generated === total
            ? "completed"
            : task.generation === "waiting" || task.generation === "paused"
              ? "pending"
              : "running",
      sampleTotal: total,
      unclaimedSamples: 0,
      claimedSamples: total,
      processedSamples: generated,
      assigneeName: project.config.modelName,
      rework: task.status === "rework",
      isTrial: task.isTrial,
      llmState:
        task.status === "published"
          ? llmText("published")
          : task.requiresInspection
            ? llmText("inspecting")
            : task.status === "rework"
              ? llmText("rework")
              : task.generation === "paused"
                ? llmText("paused")
                : task.generation === "waiting"
                  ? llmText("waitingTrial")
                  : task.generation === "failed"
                    ? llmText("failed")
                    : llmText("ready"),
    };
    const reviews = task.reviewTaskIds.map((id, index): ProjectTaskRow => {
      const level = index + 1,
        complete = task.completedLevels.includes(level);
      const current = task.status === "review" && task.reviewLevel === level;
      const required =
        task.isTrial && level === 1
          ? total
          : Math.max(
              1,
              Math.ceil(
                (total *
                  (project.config.reviewPercents?.[index] ??
                    project.config.reviewPercent)) /
                  100,
              ),
            );
      return {
        id,
        taskName:
          project.projectName +
          " · " +
          task.name +
          " · " +
          llmText("reviewLevel", { level }),
        type: "review",
        status: complete
          ? "completed"
          : current || (task.status === "rework" && level === 1)
            ? "running"
            : "pending",
        sampleTotal: required,
        unclaimedSamples: 0,
        claimedSamples: current || complete ? required : 0,
        processedSamples: complete
          ? required
          : current
            ? task.reviewedSampleIds.filter((id) =>
                requiredReviewSamples(project, task).includes(id),
              ).length
            : 0,
        isTrial: task.isTrial,
        reviewLevel: level,
        llmState: task.requiresInspection ? llmText("inspecting") : undefined,
      };
    });
    return [annotation, ...reviews];
  });
}

/** 未配置本类型的项目返回null，由原任务适配继续处理，不生成默认LLM样例。 */
export async function getLlmTaskRows(
  projectCode: string,
): Promise<ProjectTaskRow[] | null> {
  const project = await getLlmProject(projectCode);
  return project ? projectToLlmTaskRows(project) : null;
}
