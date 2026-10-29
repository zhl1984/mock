import { allIssues, deepCopy } from "./model.mjs";
const pending = new Map();
let sequence = 0;
/** Same-origin host owns API calls and persistence; iframe never reads browser storage. */
export function requestHost(operation, payload = {}) {
  return new Promise((resolve, reject) => {
    const id = `vla-${++sequence}`;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("工作台数据请求超时，请重试"));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
    window.parent.postMessage(
      { type: "vla-request", id, operation, ...payload },
      window.location.origin,
    );
  });
}
/** Only the actual same-origin parent can resolve an outstanding request. */
export function listenForHost() {
  window.addEventListener("message", (event) => {
    if (
      event.source !== window.parent ||
      event.origin !== window.location.origin ||
      event.data?.type !== "vla-response"
    )
      return;
    const request = pending.get(event.data.id);
    if (!request) return;
    clearTimeout(request.timer);
    pending.delete(event.data.id);
    if (event.data.error) request.reject(new Error(event.data.error));
    else request.resolve(event.data.data);
  });
}
/** Confirmation is separate from submission; edits invalidate only affected samples. */
export function sampleStatus(sample) {
  const complete = sample.segments.filter((s) => s.confirmed).length;
  const percent = Math.round(
    (complete / Math.max(1, sample.segments.length)) * 100,
  );
  const touched = sample.segments.some(
    (s) =>
      s.evidence.length || s.qa.length || Object.values(s.values).some(Boolean),
  );
  return {
    percent,
    label: sample.submitted
      ? "已提交审核"
      : percent === 100
        ? "标注完成"
        : touched
          ? "标注中"
          : "待标注",
  };
}
/** Export a platform schema with provenance, raw sensor references, graph and quality state. */
export function exportSample(sample) {
  const copy = deepCopy(sample);
  return {
    schema: "shuqing.drivelm-demo.v1",
    exportedAt: new Date().toISOString(),
    status: sampleStatus(copy),
    annotation: copy,
    graph: copy.segments.flatMap((s) =>
      s.qa.map((q) => ({
        id: `${s.id}/${q.id}`,
        kind: q.kind,
        question: q.question,
        answer: q.answer,
        evidenceIds: s.evidence.map((e) => e.id),
        objectIds: s.objects,
        dependsOn: (q.dependsOn ?? []).map((id) => `${s.id}/${id}`),
      })),
    ),
    validation: allIssues(copy),
    geometry: {
      boxes: "percent_of_original_image",
      axis: "x_right_y_down",
      originalImageSize: [1600, 900],
    },
    notice:
      "平台自定义导出，非DriveLM官方训练格式；语言为演示标注，未提供车辆控制信号。",
  };
}
