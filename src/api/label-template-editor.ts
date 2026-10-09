const MODEL_MATCHING_AUTHORIZATION_KEY =
  "label-template-editor:model-matching-authorized";

/**
 * 校验当前账号是否可配置模型标签映射。
 * 当前 UI 设计分支使用会话级 Mock，未显式设置为 false 时默认已授权。
 */
export async function checkModelLabelMatchingAuthorizationMock(): Promise<boolean> {
  await Promise.resolve();
  return sessionStorage.getItem(MODEL_MATCHING_AUTHORIZATION_KEY) !== "false";
}
