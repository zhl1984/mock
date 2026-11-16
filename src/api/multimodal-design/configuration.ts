import type { DesignConfig, ModelOption, SourceResult } from "./types";

/**
 * 以完整配置内容标识试跑，避免保存新字段后继续使用旧版确认。
 * @param config 当前项目配置；新增字段自动进入指纹。
 * @returns 只用于同一设计会话比较的完整序列化内容。
 */
export function configFingerprint(config: DesignConfig): string {
  return JSON.stringify(config);
}

/**
 * 返回业务错误键，页面统一翻译；不把不匹配模型或来源当作可运行配置。
 * @param config 当前草稿，试跑和正式建批使用相同准入规则。
 * @param models 本轮模拟服务能力，不代表真实模型能力验证。
 * @param sources 固定来源版本清单；具体转换及素材校验在生成管线执行。
 * @returns 去重的问题键；空集合仍须继续执行代表样本结果校验。
 */
export function getConfigIssues(
  config: DesignConfig,
  models: ModelOption[],
  sources: SourceResult[],
): string[] {
  const issues: string[] = [];
  if (!config.projectName.trim() || !config.prompt.trim() || !config.datasetId)
    issues.push("requiredConfig");
  if (
    !Number.isInteger(config.batchSize) ||
    config.batchSize < 1 ||
    !Number.isInteger(config.reviewLevels) ||
    config.reviewLevels < 1 ||
    config.reviewLevels > 5
  )
    issues.push("invalidNumber");
  // 视频采样和模型多帧上限均在运行前验证，不静默丢帧。
  if (
    config.inputMode !== "image" &&
    (!Number.isFinite(config.frameInterval) ||
      config.frameInterval <= 0 ||
      !Number.isFinite(config.clipDuration) ||
      config.clipDuration <= 0)
  )
    issues.push("invalidVideo");
  const model = models.find((item) => item.id === config.modelId);
  if (
    !model ||
    !model.modes.includes(config.inputMode) ||
    config.tools.some((tool) => !model.tools.includes(tool)) ||
    (config.inputMode === "clips" &&
      (!model.tracking ||
        Math.ceil(config.clipDuration / config.frameInterval) >
          model.maxFrames))
  )
    issues.push("modelCapability");
  // 自由文本不强制结构化字段；启用结构化时字段名必须唯一。
  if (
    config.outputFormat === "structured" &&
    (!config.fields.length ||
      config.fields.some(
        (field) =>
          !field.name.trim() ||
          (field.type === "enum" && !field.options.trim()),
      ) ||
      new Set(config.fields.map((field) => field.name)).size !==
        config.fields.length)
  )
    issues.push("invalidSchema");
  // 空空间工具表示纯语义；有工具时必须提供可引用类别。
  if (
    config.tools.length &&
    (!config.categories.length ||
      config.categories.some((category) => !category.name.trim()))
  )
    issues.push("invalidSchema");
  // 骨骼点名及连线在同一规范定义，禁止引用不存在的点。
  const points = config.skeletonPoints
    .split(/[,，]/)
    .map((value) => value.trim())
    .filter(Boolean);
  if (
    config.tools.includes("skeleton") &&
    (points.length < 2 ||
      !config.skeletonEdges.trim() ||
      config.skeletonEdges
        .split(/[,，]/)
        .some(
          (edge) =>
            !/^\d+-\d+$/.test(edge.trim()) ||
            edge.split("-").some((point) => Number(point) >= points.length),
        ))
  )
    issues.push("invalidSkeleton");
  // 每一级均需有审核人员，不能靠不足层数的数组直接完成发布。
  if (
    !config.owner.trim() ||
    !config.annotator.trim() ||
    config.reviewers.slice(0, config.reviewLevels).length !==
      config.reviewLevels ||
    config.reviewers.slice(0, config.reviewLevels).some((name) => !name.trim())
  )
    issues.push("reviewersRequired");
  for (const id of [config.inheritSourceId, config.referenceSourceId].filter(
    Boolean,
  )) {
    const source = sources.find((item) => item.id === id);
    // 继承和参考都只接受正式来源，不转移来源的审核状态。
    if (!source || source.status !== "published") {
      issues.push("sourceUnpublished");
      continue;
    }
    // 参考仅要求正式来源，直接继承额外要求素材和时空精确对齐。
    if (
      id === config.inheritSourceId &&
      (!source.aligned ||
        (source.inputMode && source.inputMode !== config.inputMode))
    )
      issues.push("sourceUnaligned");
    // 名称检查只负责提示缺失映射；实际值转换不能由此判定成功。
    if (
      id === config.inheritSourceId &&
      source.fields.some(
        (name) =>
          ![
            ...config.fields.map((field) => field.name),
            ...config.categories.map((category) => category.name),
          ].includes(name) &&
          !config.mappings.some(
            (mapping) =>
              mapping.source === name &&
              [
                ...config.fields.map((field) => field.name),
                ...config.categories.map((category) => category.name),
              ].includes(mapping.target),
          ),
      )
    )
      issues.push("mappingRequired");
  }
  return [...new Set(issues)];
}
