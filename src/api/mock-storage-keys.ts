/** 只迁移设计业务快照，不读取登录信息、界面偏好或真实上传文件。 */
export function isMockStorageKey(key: string): boolean {
  return (
    [
      "project-design-v1",
      "llm-image-projects-v2",
      "dataset-annotation-results-v1",
      "multi-source-annotation-demo-v1",
      "llm-image-system-config-v1",
      "llm-image-model-options-v2",
      "model-card-overrides-v1",
      "rerank-validation-model-v1",
      "rerank-validation-dataset-v1",
      "rerank-workflow-evidence",
      "merchant-switch-design-v1",
      "generic-rule-design-v1",
      "scenario-design-v1",
      "semantic-search-design-v1",
      "dataset-unified-import-v09",
      "dataset-catalog-v1",
      "embodied-video-dataset-settings",
      "embodied-video-frames",
      "platform-dataset-catalog-v1",
      "ops-workflows-v1",
      "project-workflow-releases-v1",
      "label-template-mocks",
      "label-template-mocks:sequence",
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
