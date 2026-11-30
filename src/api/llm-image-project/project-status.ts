import { readMockStorage } from "@/api/mock-storage";
import type { ProjectStatus } from "@/api/project";

/** 根据关联任务最终质检事实投影状态，不把生成完成当成项目完成。 */
export async function getLlmProjectStatusMap(): Promise<
  Map<string, ProjectStatus>
> {
  const snapshot = await readMockStorage(
    "llm-image-projects-v2",
    (
      value: unknown,
    ): value is {
      projects: Array<{
        projectCode: string;
        tasks: Array<{ status: string; generation: string }>;
      }>;
    } => {
      if (!value || typeof value !== "object") return false;
      const projects = (value as Record<string, unknown>).projects;
      return (
        Array.isArray(projects) &&
        projects.every((project: unknown) => {
          if (!project || typeof project !== "object") return false;
          const item = project as Record<string, unknown>;
          return (
            typeof item.projectCode === "string" &&
            Array.isArray(item.tasks) &&
            item.tasks.every((task: unknown) => {
              if (!task || typeof task !== "object") return false;
              const row = task as Record<string, unknown>;
              return (
                typeof row.status === "string" &&
                typeof row.generation === "string"
              );
            })
          );
        })
      );
    },
  );
  return new Map(
    (snapshot?.projects ?? []).map((project) => [
      project.projectCode,
      project.tasks.length &&
      project.tasks.every((task) => task.status === "published")
        ? "COMPLETED"
        : project.tasks.some((task) => task.generation === "failed")
          ? "FAILED"
          : "RUNNING",
    ]),
  );
}
