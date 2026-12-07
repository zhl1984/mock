const outputRequirements = [
  "【标注输出要求】",
  "仅执行正文明确要求的标注任务，沿用正文定义的类别、字段、枚举和输出格式。",
  "仅依据本次输入提供的信息标注，无法判断时遵循正文规定的缺省值或未知值规则。",
  "如任务要求定位目标，将几何与属性关联到同一实例，并遵守约定的坐标系及图像边界。",
].join("\n");

/** 整理正文并补充通用标注约束，重复执行时保留已有要求。 */
export function optimizeMockPrompt(prompt: string): string {
  const content = prompt
    .trim()
    .replace(/(?<=[^\r\n])\r?\n(?=(?:输出格式|要求)[：:]\s*$)/gm, "\n\n");
  if (!content || content.includes(outputRequirements)) return content;
  return `${content}\n\n${outputRequirements}`;
}
