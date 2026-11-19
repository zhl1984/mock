import { readMockStorage } from "./mock-storage";
import type { LabelAttributeType } from "@/components/AttributeEditor/types";

export type ModelOutputAttribute = {
  id: string;
  name: string;
  type: LabelAttributeType;
  options?: { value: string; label: string }[];
};
export type ModelOutputLabel = {
  value: string;
  label: string;
  attributes: ModelOutputAttribute[];
};

/** 模型输出结构设计样例；TODO 接入模型服务时由API层适配为同一结构。 */
export const MODEL_OUTPUT_LABELS_MOCK: ModelOutputLabel[] = [
  "car",
  "suv",
  "bus",
  "truck",
  "pedestrian",
  "cyclist",
].map((value) => ({
  value,
  label: value,
  attributes: [
    {
      id: "color",
      name: "颜色（color）",
      type: "enum",
      options: [
        { value: "red", label: "红色（red）" },
        { value: "green", label: "绿色（green）" },
        { value: "blue", label: "蓝色（blue）" },
        { value: "black", label: "黑色（black）" },
        { value: "white", label: "白色（white）" },
      ],
    },
    {
      id: "occlusion",
      name: "遮挡程度（occlusion）",
      type: "enum",
      options: [
        { value: "none", label: "无遮挡（none）" },
        { value: "partial", label: "部分遮挡（partial）" },
        { value: "full", label: "完全遮挡（full）" },
      ],
    },
    { id: "confidence", name: "置信度（confidence）", type: "number" },
    { id: "description", name: "描述（description）", type: "text" },
    { id: "tracked", name: "已跟踪（tracked）", type: "boolean" },
    { id: "capturedAt", name: "采集日期（capturedAt）", type: "date" },
    { id: "metadata", name: "扩展信息（metadata）", type: "json" },
  ],
}));

const MODEL_MATCHING_AUTHORIZATION_KEY =
  "label-template-editor:model-matching-authorized";

/**
 * 校验当前账号是否可配置模型标签映射。
 * 当前 UI 设计分支从项目 Mock 文件读取；未显式设置为 false 时默认已授权。
 */
export async function checkModelLabelMatchingAuthorizationMock(): Promise<boolean> {
  const authorized = await readMockStorage(
    MODEL_MATCHING_AUTHORIZATION_KEY,
    (value): value is boolean => typeof value === "boolean",
  );
  return authorized !== false;
}
