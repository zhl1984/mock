import type { AnnotationSource, InheritanceInput } from "./types";

/** 只处理本次成员已审核且兼容的来源，不能从文件名或模版名称推断可继承。 */
export function eligibleAnnotations(
  ids: string[],
  sources: AnnotationSource[],
): AnnotationSource[] {
  return sources.filter(
    (source) =>
      ids.includes(source.sampleId) &&
      source.status === "passed" &&
      source.compatible,
  );
}
/** 唯一模版和项目自动关联；多个模版必须显式选择，失效答案不能继续沿用。 */
export function normalizeInheritance(
  ids: string[],
  sources: AnnotationSource[],
  input: InheritanceInput,
): InheritanceInput {
  const available = eligibleAnnotations(ids, sources);
  const templates = [...new Set(available.map((source) => source.templateId))];
  const templateId = templates.includes(input.templateId)
    ? input.templateId
    : templates.length === 1
      ? templates[0]!
      : "";
  const selected = available.filter(
    (source) => source.templateId === templateId,
  );
  const choices = Object.fromEntries(
    Object.entries(input.choices).filter(([id, answer]) =>
      selected.some((source) => source.sampleId === id && source.id === answer),
    ),
  );
  return {
    enabled: available.length > 0 && input.enabled,
    templateId,
    projectIds: [...new Set(selected.map((source) => source.projectId))],
    choices,
  };
}
/** 数量按已确定、无合格来源、未决冲突分开统计，不把待选择结果计入可继承。 */
export function summarizeInheritance(
  ids: string[],
  sources: AnnotationSource[],
  input: InheritanceInput,
) {
  const available = eligibleAnnotations(ids, sources).filter(
    (source) =>
      source.templateId === input.templateId &&
      input.projectIds.includes(source.projectId),
  );
  const rows = [...new Set(ids)].map((id) => {
    const options = available.filter((source) => source.sampleId === id);
    const chosen = options.some((source) => source.id === input.choices[id]);
    return { id, options, conflict: options.length > 1 && !chosen };
  });
  return {
    rows,
    ready: rows.filter((row) => row.options.length > 0 && !row.conflict).length,
    empty: rows.filter((row) => !row.options.length).length,
    conflicts: rows.filter((row) => row.conflict).length,
  };
}
