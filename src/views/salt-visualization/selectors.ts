import {
  dimensions,
  type ClipSample,
  type Dimension,
  type Filters,
  type Circle,
} from "./model";
/** 分面可忽略自身条件；同维OR，跨维AND。 */
export function matches(
  sample: ClipSample,
  filters: Filters,
  except?: Dimension,
): boolean {
  return dimensions.every(
    (d) =>
      d.key === except ||
      !filters[d.key].length ||
      filters[d.key].includes(sample[d.key]),
  );
}
/** 以其他维度筛选结果作分母，零类别仍保留以允许解除选择。 */
export function facets(samples: ClipSample[], filters: Filters) {
  return dimensions.map((d) => {
    const base = samples.filter((s) => matches(s, filters, d.key));
    return {
      ...d,
      total: base.length,
      rows: d.values.map((value) => {
        const count = base.filter((s) => s[d.key] === value).length;
        return {
          value,
          count,
          percent: base.length ? (count / base.length) * 100 : 0,
        };
      }),
    };
  });
}
/** 圆边界计入覆盖；some自然去重，不使用装饰光晕半径。 */
export function isCovered(
  point: { x: number; y: number },
  circles: Circle[],
): boolean {
  return circles.some(
    (c) =>
      (point.x - c.x) ** 2 + (point.y - c.y) ** 2 <= c.radius2D ** 2 + 1e-8,
  );
}
/** 使用稳定原始ID排序，排序后再计算分页位置。 */
export function sortSamples(
  samples: ClipSample[],
  field: "id" | "frameCount",
  descending: boolean,
): ClipSample[] {
  return [...samples].sort(
    (a, b) =>
      ((field === "id"
        ? a.id.localeCompare(b.id)
        : a.frameCount - b.frameCount) || a.id.localeCompare(b.id)) *
      (descending ? -1 : 1),
  );
}
