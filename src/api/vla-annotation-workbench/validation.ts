import type { VlaSample } from "./types";

/** 消息桥及文件均为数据边界，先检验结构再调用工作台业务校验。 */
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
/** 数组中的数字必须有限，防止NaN污染时间和框坐标。 */
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
/** 只接受字符串属性映射，空字符串留给业务必填检查。 */
const strings = (value: unknown): boolean =>
  record(value) && Object.values(value).every((v) => typeof v === "string");
/** 引用集合保存稳定ID，不接受混合类型数组。 */
const ids = (value: unknown): boolean =>
  Array.isArray(value) && value.every((v) => typeof v === "string");
/** 对象框约束为图像百分比，避免越界绘制或不可解析的相机编号。 */
function box(value: unknown): boolean {
  return (
    record(value) &&
    ["camera", "time", "x", "y", "w", "h"].every((k) => finite(value[k])) &&
    Number.isInteger(value.camera) &&
    Number(value.camera) >= 0 &&
    Number(value.camera) < 6 &&
    Number(value.x) >= 0 &&
    Number(value.y) >= 0 &&
    Number(value.w) > 0 &&
    Number(value.h) > 0 &&
    Number(value.x) + Number(value.w) <= 100.001 &&
    Number(value.y) + Number(value.h) <= 100.001
  );
}
/** 完整检查可编辑部分；不可编辑采集元数据保存时另与内置来源逐项比较。 */
export function isVlaSample(value: unknown): value is VlaSample {
  if (
    !record(value) ||
    !["itemId", "episodeId", "name"].every(
      (k) => typeof value[k] === "string",
    ) ||
    typeof value.submitted !== "boolean" ||
    !finite(value.durationMs) ||
    value.durationMs <= 0 ||
    !strings(value.context) ||
    !record(value.source) ||
    !strings(value.source) ||
    !record(value.media) ||
    !Array.isArray(value.media.frames) ||
    value.media.frames.length !== 40 ||
    !Array.isArray(value.segments) ||
    !Array.isArray(value.objects)
  )
    return false;
  // 原始相机和点云字段必须存在；来源内容随后与固定样例比较，不能被标注消息改写。
  if (
    !value.media.frames.every(
      (f: unknown) =>
        record(f) &&
        typeof f.sampleToken === "string" &&
        finite(f.timestampUs) &&
        finite(f.offsetMs) &&
        Array.isArray(f.cameras) &&
        f.cameras.length === 6 &&
        f.cameras.every(
          (c: unknown) =>
            record(c) &&
            typeof c.path === "string" &&
            typeof c.channel === "string" &&
            finite(c.timestampUs) &&
            record(c.calibration) &&
            record(c.egoPose),
        ) &&
        record(f.lidar) &&
        typeof f.lidar.path === "string",
    )
  )
    return false;
  if (
    !value.objects.every(
      (o: unknown) =>
        record(o) &&
        typeof o.id === "string" &&
        typeof o.name === "string" &&
        ["vehicle", "pedestrian", "signal", "cyclist"].includes(
          String(o.labelId),
        ) &&
        record(o.attributes) &&
        Object.values(o.attributes).every(
          (v) => typeof v === "string" || typeof v === "boolean" || finite(v),
        ) &&
        Array.isArray(o.frames) &&
        o.frames.every(box),
    )
  )
    return false;
  return value.segments.every(
    (s: unknown) =>
      record(s) &&
      typeof s.id === "string" &&
      typeof s.title === "string" &&
      typeof s.review === "string" &&
      typeof s.confirmed === "boolean" &&
      ["start", "end", "cutoff"].every((k) => finite(s[k])) &&
      ids(s.objects) &&
      strings(s.values) &&
      record(s.checks) &&
      ["grounded", "noFuture", "source"].every(
        (k) => record(s.checks) && typeof s.checks[k] === "boolean",
      ) &&
      Array.isArray(s.evidence) &&
      s.evidence.every(
        (e: unknown) =>
          record(e) &&
          typeof e.id === "string" &&
          finite(e.time) &&
          Number.isInteger(e.camera) &&
          Number(e.camera) >= 0 &&
          Number(e.camera) < 6 &&
          (e.object === undefined || typeof e.object === "string"),
      ) &&
      Array.isArray(s.qa) &&
      s.qa.every(
        (q: unknown) =>
          record(q) &&
          ["id", "kind", "question", "answer"].every(
            (k) => typeof q[k] === "string",
          ) &&
          finite(q.time) &&
          ids(q.dependsOn),
      ),
  );
}
