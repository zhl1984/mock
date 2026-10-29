/** Existing template contract, with a separate driving example configuration. */
const choices = (values) =>
  values.map((value, index) => ({
    id: `option-${index}`,
    displayName: value,
    exportName: value,
    value,
    description: "",
    isDefault: false,
  }));
const attr = (
  id,
  displayName,
  type,
  options = [],
  required = false,
  extra = {},
) => ({
  id,
  displayName,
  exportName: id,
  type,
  unit: "",
  readonly: false,
  required,
  optionsMultiple: false,
  children: choices(options),
  ...extra,
});
const label = (id, displayName, color, attributes, tool = "rectangle") => ({
  id,
  displayName,
  exportName: id,
  color,
  tool,
  attributes,
  keypointAttributes: [],
  constraintMode: "standard",
  constraints: {
    length: ["", ""],
    width: ["", ""],
    area: ["", ""],
    points: ["", ""],
  },
});
export const template = {
  name: "驾驶场景标签模板",
  labels: [
    label("vehicle", "车辆", "#1677ff", [
      attr(
        "vehicle-type",
        "车辆类型",
        "enum",
        ["小轿车", "货车", "公交车", "其他", "无法判断"],
        true,
      ),
      attr(
        "visibility",
        "可见性",
        "enum",
        ["清晰可见", "部分遮挡", "无法判断"],
        true,
      ),
      attr("object-note", "对象备注", "text"),
    ]),
    label("pedestrian", "行人", "#faad14", [
      attr(
        "visibility",
        "可见性",
        "enum",
        ["清晰可见", "部分遮挡", "无法判断"],
        true,
      ),
      attr(
        "observed-motion",
        "当前运动",
        "enum",
        ["站立", "行走", "奔跑", "无法判断"],
        true,
      ),
    ]),
    label("signal", "交通信号", "#13a987", [
      attr(
        "signal-type",
        "信号类型",
        "enum",
        ["交通灯", "交通标志", "道路标线"],
        true,
      ),
      attr(
        "signal-state",
        "可见状态",
        "enum",
        ["红灯", "绿灯", "黄灯", "无法判断"],
        true,
      ),
    ]),
    label("cyclist", "骑行者", "#722ed1", [
      attr(
        "visibility",
        "可见性",
        "enum",
        ["清晰可见", "部分遮挡", "无法判断"],
        true,
      ),
    ]),
  ],
  globalLabels: [
    label("driving-semantics", "驾驶语义", "#1677ff", [
      attr(
        "behavior",
        "驾驶行为",
        "enum",
        [
          "接近路口",
          "路口通行观察",
          "保持行驶",
          "减速礼让",
          "停车等待",
          "起步通行",
          "变道",
          "无法判断",
        ],
        true,
      ),
      attr("observation", "观察事实", "text", [], true),
      attr("instruction", "建议动作", "text", [], true),
      attr("reason", "证据依据", "text", [], true),
      attr("prediction", "可能变化", "text", [], false),
    ]),
    label("road-context", "道路环境", "#595959", [
      attr(
        "scene",
        "道路类型",
        "enum",
        ["城市路口", "城市道路", "高速公路", "园区道路", "其他"],
        true,
      ),
      attr(
        "weather",
        "天气",
        "enum",
        ["晴", "阴", "雨", "雪", "无法判断"],
        true,
      ),
      attr("light", "光照", "enum", ["白天", "夜间", "昏暗", "无法判断"], true),
      attr("goal", "任务目标", "text", [], true),
    ]),
  ],
  modelMatchingEnabled: false,
  modelLabelMatches: [],
};
export const duration = 8000;
export const sampleFrameMs = 500;
export const cameras = ["左前", "前视", "右前", "后视", "左后", "右后"];
export const seed = {
  episodeId: "EP-001",
  submitted: false,
  context: {
    scene: "城市路口",
    weather: "晴",
    light: "白天",
    goal: "观察路口通行环境，保持本车道并关注前方参与者。",
  },
  segments: [
    {
      id: "A01",
      start: 0,
      end: 2000,
      title: "接近路口",
      confirmed: true,
      cutoff: 1500,
      objects: ["T01"],
      evidence: [{ id: "E01", camera: 1, time: 1500, object: "T01" }],
      values: {
        behavior: "接近路口",
        observation: "路口可见多辆车辆，白色车辆位于画面左前方。",
        instruction: "关注前方车辆与信号状态，保持本车道。",
        reason: "CAM 01 在观察截止时刻可见白色车辆与路口环境。",
        prediction: "",
      },
      qa: [],
      checks: { grounded: true, noFuture: true, source: true },
      review: "",
    },
    {
      id: "A02",
      start: 2001,
      end: 5500,
      title: "路口通行观察",
      confirmed: false,
      cutoff: 3000,
      objects: ["T01", "T02"],
      evidence: [
        { id: "E02", camera: 1, time: 3000, object: "T01" },
        { id: "E03", camera: 1, time: 3000, object: "T02" },
      ],
      values: {
        behavior: "路口通行观察",
        observation: "画面左前方可见一辆白色小轿车，前方道路延伸至路口。",
        instruction:
          "保持对路口通行环境的观察，核对信号和前方车辆后再判断通行。",
        reason: "",
        prediction: "",
      },
      qa: [],
      checks: { grounded: false, noFuture: false, source: false },
      review: "",
    },
    {
      id: "A03",
      start: 5501,
      end: 8000,
      title: "保持行驶",
      confirmed: false,
      cutoff: 6000,
      objects: [],
      evidence: [],
      values: {
        behavior: "保持行驶",
        observation: "",
        instruction: "",
        reason: "",
        prediction: "",
      },
      qa: [],
      checks: { grounded: false, noFuture: false, source: false },
      review: "",
    },
  ],
  objects: [
    {
      id: "T01",
      name: "白色小轿车",
      labelId: "vehicle",
      attributes: {
        "vehicle-type": "小轿车",
        visibility: "清晰可见",
        "object-note": "",
      },
      frames: [
        { camera: 1, time: 1500, x: 18, y: 52, w: 17, h: 20 },
        { camera: 1, time: 3000, x: 18, y: 52, w: 17, h: 20 },
      ],
    },
    {
      id: "T02",
      name: "前方交通信号",
      labelId: "signal",
      attributes: { "signal-type": "交通灯", "signal-state": "无法判断" },
      frames: [{ camera: 1, time: 3000, x: 41, y: 18, w: 6, h: 14 }],
    },
  ],
};
export const deepCopy = (value) => JSON.parse(JSON.stringify(value));
export const time = (value) => {
  const seconds = Math.max(0, Math.round(value)) / 1000;
  return `00:${seconds.toFixed(3).padStart(6, "0")}`;
};
/** Completeness respects human uncertainty but never silently substitutes observations or controls. */
export function issuesForSegment(
  segment,
  model,
  { includeConfirmation = true } = {},
) {
  const issues = [];
  const add = (field, message, step = "language") =>
    issues.push({ segment: segment.id, field, message, step, level: "error" });
  if (
    segment.start < 0 ||
    segment.end > (model.durationMs ?? duration) ||
    segment.start >= segment.end
  )
    add("range", "时间范围无效，请核对起止点。", "range");
  const overlap = model.segments.some(
    (other) =>
      other.id !== segment.id &&
      segment.start < other.end &&
      segment.end > other.start,
  );
  if (overlap) add("range", "与其他驾驶片段重叠，请人工调整边界。", "range");
  if (segment.cutoff < segment.start || segment.cutoff > segment.end)
    add("cutoff", "观察截止时间必须位于当前片段内。", "evidence");
  for (const a of template.globalLabels[0].attributes) {
    if (a.required && !String(segment.values[a.id] ?? "").trim())
      add(a.id, `请填写${a.displayName}。`);
  }
  if (!segment.evidence.length)
    add("evidence", "至少关联一条观察证据。", "evidence");
  if (segment.evidence.some((e) => e.time > segment.cutoff))
    add(
      "evidence",
      "存在晚于观察截止时间的证据，不能用于当时的决策。",
      "evidence",
    );
  for (const id of segment.objects) {
    const obj = model.objects.find((o) => o.id === id);
    const config = template.labels.find((l) => l.id === obj?.labelId);
    if (!obj || !config) {
      add("objects", "对象标签无法解析，请重新选择。", "evidence");
      continue;
    }
    for (const a of config.attributes) {
      if (a.required && !String(obj.attributes[a.id] ?? "").trim())
        add("objects", `${obj.name}：请填写${a.displayName}。`, "evidence");
    }
  }
  for (const qa of segment.qa) {
    if (!qa.question.trim() || !qa.answer.trim())
      add("qa", "补充问答需同时填写问题和答案。");
    if (qa.time > segment.cutoff) add("qa", "问答观察时刻晚于观察截止时间。");
  }
  // DriveLM 演示要求三类问答和明确的对象依据，旧独立原型保留可选问答契约。
  if (model.source?.annotationSource === "platform_demo_not_official_drivelm") {
    for (const kind of ["感知问答", "预测问答", "规划问答"]) {
      if (!segment.qa.some((q) => q.kind === kind))
        add("qa", `请补充${kind}。`);
    }
    if (!segment.objects.length)
      add("objects", "请关联至少一个关键对象。", "evidence");
    const nodes = new Map(segment.qa.map((q) => [q.id, q]));
    if (nodes.size !== segment.qa.length) add("qa", "问答ID重复，请重新添加。");
    // DFS只沿当前片段的依赖，既防止自引用也防止间接循环。
    const visiting = new Set(),
      visited = new Set();
    const cyclic = (id) => {
      if (visiting.has(id)) return true;
      if (visited.has(id) || !nodes.has(id)) return false;
      visiting.add(id);
      if ((nodes.get(id).dependsOn ?? []).some(cyclic)) return true;
      visiting.delete(id);
      visited.add(id);
      return false;
    };
    for (const q of segment.qa) {
      if (!["感知问答", "预测问答", "规划问答"].includes(q.kind))
        add("qa", "请选择有效问答类型。");
      if ((q.dependsOn ?? []).some((id) => !nodes.has(id)))
        add("qa", "前置问答不存在于当前片段。");
      if (
        q.kind === "规划问答" &&
        !(q.dependsOn ?? []).some((id) =>
          ["感知问答", "预测问答"].includes(nodes.get(id)?.kind),
        )
      )
        add("qa", "规划问答需关联感知或预测依据。");
      if (q.time < segment.start) add("qa", "问答观察时刻早于当前片段。");
    }
    if (segment.qa.some((q) => cyclic(q.id)))
      add("qa", "问答依赖存在循环或自引用。");
    for (const e of segment.evidence) {
      if (e.time < segment.start || e.time > segment.end)
        add("evidence", "证据不在当前片段内。", "evidence");
      if (e.object && !segment.objects.includes(e.object))
        add("evidence", "证据关联的对象不在当前片段。", "evidence");
    }
  }
  if (!segment.checks.grounded)
    add("grounded", "请确认语言与当前观察证据一致。", "review");
  if (!segment.checks.noFuture)
    add("noFuture", "请确认决策依据没有使用未来信息。", "review");
  if (!segment.checks.source)
    add("source", "请确认建议动作与实际动作来源已区分。", "review");
  if (segment.review.trim())
    issues.push({
      segment: segment.id,
      field: "review",
      step: "review",
      level: "warning",
      message: `需复核：${segment.review}`,
    });
  if (includeConfirmation && !segment.confirmed)
    add("confirmed", "尚未完成人工确认。", "review");
  return issues;
}
export function allIssues(model) {
  const issues = model.segments.flatMap((s) => issuesForSegment(s, model));
  for (const a of template.globalLabels[1].attributes) {
    if (a.required && !String(model.context[a.id] ?? "").trim())
      issues.push({
        segment: model.segments[0]?.id,
        field: a.id,
        step: "episode",
        level: "error",
        message: `整段信息：请填写${a.displayName}。`,
      });
  }
  if (!model.segments.length)
    issues.push({
      step: "range",
      field: "segments",
      level: "error",
      message: "至少创建一个驾驶片段。",
    });
  return issues;
}
