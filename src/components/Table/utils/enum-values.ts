/** 读取 dmFilter 多选数组，兼容旧单值；按候选顺序去重并剔除无效值。 */
export function readEnumFilterValues<T extends string | number>(
  input: unknown,
  candidates: readonly T[],
): T[] {
  const values = Array.isArray(input) ? input.flat() : [input];
  return candidates.filter((candidate) => values.includes(candidate));
}
