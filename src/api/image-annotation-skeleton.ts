import { readMockStorage } from "./mock-storage";
import {
  emptySkeleton,
  isSkeletonConfig,
  type SkeletonConfig,
} from "@/views/label-management/skeleton-model";

export interface SkeletonLabelOption {
  id: string;
  label: string;
  color: string;
  skeleton?: SkeletonConfig;
}
interface TemplateRecord {
  id: string;
  name: string;
}
interface TemplateLabels {
  labels: unknown[];
}
const templateName = "2D道路脸人机非模板";

/** 读取模板目录所需的最小契约，损坏记录由存储层明确报错。 */
function isTemplates(value: unknown): value is TemplateRecord[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item && typeof item.id === "string" && typeof item.name === "string",
    )
  );
}
/** 只要求标签集合存在，具体骨骼标签在下面逐项校验。 */
function isTemplateLabels(value: unknown): value is TemplateLabels {
  return (
    !!value &&
    typeof value === "object" &&
    Array.isArray((value as TemplateLabels).labels)
  );
}
/** 所有2D标签展示读取同一模板，只返回普通标签集合，不混入全局标签。 */
async function readTemplateLabels(): Promise<unknown[]> {
  const templates = await readMockStorage("label-template-mocks", isTemplates);
  const template = templates?.find((item) => item.name === templateName);
  if (!template) throw new Error("未找到标签模板：" + templateName);
  const data = await readMockStorage(
    "label-template-editor:" + template.id,
    isTemplateLabels,
  );
  if (!data) throw new Error("标签模板内容不存在");
  return data.labels;
}

/** 获取模板标签颜色，不要求非骨骼标签具有骨骼拓扑。 */
export async function getImageAnnotationTemplateColors(): Promise<
  Array<Pick<SkeletonLabelOption, "id" | "label" | "color">>
> {
  const labels = await readTemplateLabels();
  return labels.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const item = value as Record<string, unknown>;
    // 不完整的历史标签不能覆盖已有有效配色。
    return typeof item.id === "string" &&
      typeof item.displayName === "string" &&
      typeof item.color === "string" &&
      item.color.trim()
      ? [{ id: item.id, label: item.displayName, color: item.color }]
      : [];
  });
}

/** 按模板名称定位后只返回普通骨骼标签，不混入全局标签和其他工具。 */
export async function getImageAnnotationSkeletonLabels(): Promise<
  SkeletonLabelOption[]
> {
  const labels = await readTemplateLabels();
  return labels.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const item = value as Record<string, unknown>;
    if (item.tool !== "skeleton") return [];
    // 不用列表序号或虚构名称替代配置，异常项需要用户修正模板。
    if (
      typeof item.id !== "string" ||
      typeof item.displayName !== "string" ||
      typeof item.color !== "string"
    )
      throw new Error("骨骼点标签配置不完整");
    if (item.skeleton !== undefined && !isSkeletonConfig(item.skeleton))
      throw new Error("骨骼点或连线配置不完整");
    return [
      {
        id: item.id,
        label: item.displayName,
        color: item.color,
        skeleton: item.skeleton ?? emptySkeleton(),
      },
    ];
  });
}
