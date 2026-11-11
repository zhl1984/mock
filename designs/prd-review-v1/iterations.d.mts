export interface IterationData {
  body: string;
  iterations: string[];
  owners: Record<string, string>;
}
export interface RequirementUnit {
  key: string;
  text: string;
  start: number;
  end: number;
  kind: string;
}
/** 读取与维护段落归属；版本按创建顺序排列。 */
export function readIterations(content: string): IterationData;
export function requirementUnits(body: string): RequirementUnit[];
export function updateIterations(
  previous: string,
  body: string,
  selected: string,
  restoreFrom?: string,
): string;
export function paintIterations(
  root: Element,
  content: string,
  selected: string,
): boolean;
export function assignIteration(
  content: string,
  keys: string[],
  selected: string,
): string;
export function exportIterationMarkdown(
  content: string,
  selected?: string,
): string;
