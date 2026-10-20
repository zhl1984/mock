import { readMockStorage } from "./mock-storage";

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
