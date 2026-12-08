/** 允许本机 Vite 读写的业务快照。 */
export function isMockFileKey(key: string): boolean {
  return (
    [
      "project-design-v1",
      "model-config-v1",
      "model-card-overrides-v1",
      "organization-team-v1",
      "organization-merchants-v1",
      "annotation-types-v1",
      "ops-workflows-v1",
      "label-template-mocks",
      "label-template-mocks:sequence",
      "label-catalog-v1",
      "generic-rule-design-v1",
      "labeled-rules-v1",
      "quality-plans-v1",
      "scenario-design-v1",
      "dataset-catalog-v1",
      "dataset-unified-import-v09",
      "dataset-local-imports-v1",
      "platform-dataset-catalog-v1",
      "semantic-search-design-v1",
      "model-search-settings-v1",
      "dataset-annotation-results-v1",
      "llm-image-projects-v2",
      "project-workflow-releases-v1",
      "embodied-video-dataset-settings",
      "embodied-video-frames",
      "multi-source-annotation-demo-v1",
      "llm-image-system-config-v1",
      "llm-image-model-options-v2",
      "rerank-validation-model-v1",
      "rerank-validation-dataset-v1",
    ].includes(key) ||
    /^(?:prompt-templates-v1:(?:single-merchant|[1-9][0-9]*)|(?:label-template-editor|scenario-workbench-v1|scenario-workflow-config-v1):[0-9]+|(?:hkydesign-project-detail|project-task-mocks):[\w-]+|(?:image-annotation-mock|lane-line-annotation-v1|medical-annotation|point-cloud-qc|embodied-annotation|vla-annotation):[\w:-]{1,200})$/.test(
      key,
    )
  );
}

/** 只迁移设计业务快照，不读取登录信息、界面偏好或真实上传文件。 */
export function isMockStorageKey(key: string): boolean {
  return (
    isMockFileKey(key) ||
    [
      "rerank-workflow-evidence",
      "merchant-switch-design-v1",
      "upload-task-mock",
      "image-annotation-ai-v1",
      "point-cloud-ai-v1",
      "lane-line-ai-v1",
      "vla-annotation:PJLOCAL9009:project-task-1",
      "vla-annotation:PJLOCAL9009:project-task-3",
      "vla-annotation:PJLOCAL9009:project-task-5",
    ].includes(key) ||
    /^prompt-templates-v1:(single-merchant|[1-9][0-9]*)$/.test(key) ||
    /^workflow-dataset-runs:(single-merchant|[1-9][0-9]*):[1-9][0-9]*$/.test(
      key,
    ) ||
    /^rerank-validation-annotation-v1:(single-merchant|[1-9][0-9]*)$/.test(
      key,
    ) ||
    /^(hkydesign-project-detail|project-task-mocks|label-template-editor|image-annotation-mock|medical-annotation|point-cloud-qc|embodied-annotation|embodied-task-media|scenario-workbench-v1|scenario-workflow-config-v1):[^\r\n]{1,300}$/.test(
      key,
    )
  );
}
