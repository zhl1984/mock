import {
  requestHost,
  listenForHost,
  sampleStatus,
  exportSample,
} from "./demo-session.mjs";
import { createSceneViewer } from "./scene.mjs";
import { createSupportSurfaces } from "./support.mjs";
import { icon, fillIcons } from "./icons.mjs";
import {
  template,
  seed,
  duration,
  cameras,
  deepCopy,
  time,
  issuesForSegment,
  allIssues,
} from "./model.mjs";
const $ = (selector) => document.querySelector(selector);
const demoEnabled = new URLSearchParams(window.location.search).has(
  "projectId",
);
let demoTask = null,
  saving = false;
const sessions = new Map();
const mediaPath = (path) =>
  new URL(`../../media/vla-drivelm/${path}`, window.location.href).href;
const totalDuration = () => model.durationMs ?? duration;
const frameTimes = () =>
  model.media?.frames.map((f) => f.offsetMs) ??
  Array.from({ length: 16 }, (_, i) => i * 500);
const frameAt = (ms) =>
  frameTimes().reduce((best, value, i) => (value <= ms ? i : best), 0);
const frameTime = (index) =>
  frameTimes()[Math.max(0, Math.min(frameTimes().length - 1, index))];
const lastFrameTime = () => frameTimes().at(-1);
/** Store draft and undo baselines independently so sample switching never discards edits. */
function retainSession() {
  if (demoTask && model.itemId)
    sessions.set(model.itemId, {
      model,
      history,
      future,
      saved,
      selected,
      step,
      currentMs,
    });
}
/** Switching is a view operation; saving another sample must not overwrite this draft. */
function switchSample(id) {
  pause();
  retainSession();
  const initial = demoTask.samples.find((sample) => sample.itemId === id);
  if (!initial) throw new Error("样本不存在");
  const session = sessions.get(id);
  model = session?.model ?? deepCopy(initial);
  history = session?.history ?? [];
  future = session?.future ?? [];
  saved = session?.saved ?? JSON.stringify(model);
  selected =
    session?.selected ??
    model.segments.find((seg) => !seg.confirmed)?.id ??
    model.segments[0]?.id;
  step =
    session?.step ??
    (model.segments.every((seg) => seg.confirmed) ? "language" : "range");
  currentMs = session?.currentMs ?? current()?.start ?? 0;
  group = null;
  drawing = false;
  closeDrawer();
  $("#modal-overlay").hidden = true;
  $("#toast").hidden = true;
  // Use the corresponding raw LiDAR, never the old illustrative semantic scene.
  window.VLA_DEMO_FRAME_PATHS = model.media.frames.map((f) =>
    mediaPath(f.lidar.path),
  );
  pointCloud.command("invalidate");
  pointCloud.command("mode", "raw");
  $("#scene-mode").value = "raw";
  $("#scene-mode").disabled = true;
  renderAll();
  $("#inspector-scroll").scrollTop = 0;
}
/** Acknowledge save/submission only after host persistence completes; preserve input on failure. */
async function persistSample(submit = false) {
  if (saving || model.submitted) return;
  saving = true;
  const snapshot = deepCopy(model);
  snapshot.submitted = submit;
  const serialized = JSON.stringify(model);
  renderAll();
  try {
    const result = await requestHost("save", { sample: snapshot });
    if (submit) model = result;
    saved = submit ? JSON.stringify(result) : serialized;
    const index = demoTask.samples.findIndex((v) => v.itemId === result.itemId);
    demoTask.samples[index] = result;
    if (submit) {
      $("#modal-overlay").hidden = true;
      closeDrawer();
    }
    notify(submit ? "已提交审核，当前样本已锁定。" : "当前样本已暂存。");
  } catch (error) {
    notify(`保存失败：${error.message}；输入已保留，可重试。`);
  } finally {
    saving = false;
    renderAll();
  }
}
/** Loading failure blocks the sample surface rather than falling back to unrelated media. */
async function initializeDemo() {
  document.body.classList.add("vla-loading");
  $("#demo-load-state").hidden = false;
  $("#demo-load-message").textContent = "正在加载两个完整 nuScenes 场景…";
  try {
    demoTask = await requestHost("load");
    const requested =
      new URLSearchParams(window.location.search).get("itemId") ||
      "project-sample-1";
    switchSample(requested);
    document.body.classList.remove("vla-loading");
    $("#demo-load-state").hidden = true;
  } catch (error) {
    $("#demo-load-message").textContent = `加载失败：${error.message}`;
  }
}
/** Compact navigation leaves the existing annotation workspace intact. */
function renderSampleNav() {
  if (!demoTask) return;
  $("#sample-navigation").hidden = false;
  $("#sample-selector").innerHTML = demoTask.samples
    .map((initial, i) => {
      const sample =
        initial.itemId === model.itemId
          ? model
          : (sessions.get(initial.itemId)?.model ?? initial);
      const status = sampleStatus(sample);
      return `<option value="${sample.itemId}" ${sample.itemId === model.itemId ? "selected" : ""}>${i + 1}. ${esc(sample.name)} · ${status.label} ${status.percent}%</option>`;
    })
    .join("");
  $("#sample-selector").disabled = saving;
  $("#sample-progress").textContent =
    `${sampleStatus(model).label} · ${sampleStatus(model).percent}%`;
  $(".sample-name").textContent = model.episodeId;
  $(".sample-name").title = model.name;
  $(".sidebar-context h1").textContent = "DriveLM 结构标注演示";
  $(".sidebar-context p").textContent = "真实 nuScenes 图像 · 问答为演示标注";
  $(".sample-frame").textContent = `${model.source.sceneName} · nuScenes关键帧`;
  $("#playhead").max = lastFrameTime();
  $("#playhead").step = 1;
  $("#lidar-canvas").setAttribute(
    "aria-label",
    "真实nuScenes LiDAR点云，拖动旋转，滚轮缩放",
  );
  $("#scene-promote").setAttribute("aria-label", "放大真实点云");
  document
    .querySelectorAll('[data-action="save"], #submit, #confirm-button')
    .forEach((el) => {
      if (saving) el.disabled = true;
    });
}

/** Offline export uses embedded assets; the editable prototype keeps ordinary adjacent files. */
const frameSource = (cam, index) => {
  if (demoTask) return mediaPath(model.media.frames[index].cameras[cam].path);
  const path = `assets/cam-${cam}-${String(index).padStart(2, "0")}.jpg`;
  return window.VLA_IMAGE_ASSETS?.[path] || path;
};
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let model = deepCopy(seed),
  selected = "A02",
  step = "language",
  currentMs = 3000,
  camera = 1,
  unit = "seconds",
  zoom = 100,
  layout = "main",
  mainSensor = "camera",
  playing = false,
  loop = false,
  drawing = false,
  drawLabel = "vehicle",
  drawExisting = null;
let history = [],
  future = [],
  saved = JSON.stringify(model),
  group = null,
  playTimer = null,
  toastTimer = null,
  pan = null;
const steps = [
  ["range", "片段"],
  ["evidence", "证据"],
  ["language", "语言"],
  ["review", "核对"],
];
const pointCloud = createSceneViewer($("#lidar-canvas"), showSceneObject);
const current = () =>
  model.segments.find((s) => s.id === selected) || model.segments[0];
const obj = (id) => model.objects.find((o) => o.id === id);
const objectLabel = (o) => template.labels.find((l) => l.id === o?.labelId);
const disabled = () => (model.submitted || saving ? " disabled" : "");
const frame = () => frameAt(currentMs);
const button = (action, label, iconName, extra = "") =>
  `<button class="mini-button" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon(iconName)}</button>`;
const badge = (text, kind = "neutral") =>
  `<span class="badge ${kind}">${esc(text)}</span>`;
const guide = () => "";
const fieldLabel = (name, required = false, note = "") =>
  `<span class="field-label">${required ? '<span class="required">*</span>' : ""}<label>${esc(name)}</label>${note ? `<span class="field-note">${note}</span>` : ""}</span>`;
/** Only business edits enter history; view selection, playback and theme never do. */
function change(fn, { groupId = null, render = true } = {}) {
  if (model.submitted || saving) return;
  const before = JSON.stringify(model);
  fn(model);
  if (JSON.stringify(model) !== before) {
    if (!groupId || group !== groupId) {
      history.push(before);
      if (history.length > 60) history.shift();
    }
    future = [];
    group = groupId;
    updateHistory();
  }
  if (render) renderAll();
  else {
    renderSampleNav();
    updateSave();
    renderSidebar();
    const s = current();
    if (s) {
      $("#segment-status").className =
        `badge ${s.confirmed ? "green" : "orange"}`;
      $("#segment-status").textContent = s.confirmed ? "已确认" : "待确认";
      $("#confirm-button").innerHTML =
        (s.confirmed ? "已确认 · 下一个片段" : "确认此片段") +
        icon(s.confirmed ? "arrow-right" : "check");
    }
    fillIcons();
  }
}
function editSegment(fn, opts = {}) {
  change(() => {
    const s = current();
    if (s) {
      fn(s);
      s.confirmed = false;
    }
  }, opts);
}
function updateSave() {
  const dirty = JSON.stringify(model) !== saved;
  $("#save-status").textContent = model.submitted
    ? "已提交审核"
    : dirty
      ? "有未保存修改"
      : "已暂存";
  $("#save-status").classList.toggle("saved", !dirty);
}
function updateHistory() {
  $("#undo").disabled = !history.length || model.submitted || saving;
  $("#redo").disabled = !future.length || model.submitted || saving;
  updateSave();
}
function notify(text) {
  $("#toast").textContent = text;
  $("#toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").hidden = true), 2600);
}
function stepComplete(s, key) {
  if (key === "range")
    return s.start < s.end && s.start >= 0 && s.end <= totalDuration();
  if (key === "evidence")
    return s.evidence.length > 0 && s.evidence.every((e) => e.time <= s.cutoff);
  if (key === "language")
    return template.globalLabels[0].attributes
      .filter((a) => a.required)
      .every((a) => String(s.values[a.id] ?? "").trim());
  return s.confirmed;
}
function selectSegment(id) {
  selected = id;
  group = null;
  const s = current();
  if (s) currentMs = frameTime(frameAt(s.start));
  schedulePlayback();
  renderAll();
}
function renderSidebar() {
  const s = current();
  $("#segment-count").textContent = model.segments.length;
  $("#segment-list").innerHTML = model.segments.length
    ? model.segments
        .map(
          (seg) =>
            `<div class="segment ${seg.id === s?.id ? "active" : ""}"><button class="segment-select" data-action="select-segment" data-id="${seg.id}" aria-label="${seg.id} ${esc(seg.title)}"><span class="segment-code">${seg.id}</span><span class="segment-label"><strong>${esc(seg.title || "未命名片段")}</strong><small>${(seg.start / 1000).toFixed(3)} – ${(seg.end / 1000).toFixed(3)} s</small></span><span class="segment-mark ${seg.confirmed ? "done" : ""}">${seg.confirmed ? "✓" : "·"}</span></button>${
              seg.id === s.id
                ? `<div class="segment-objects"><div class="segment-object-head"><span>关键对象 ${seg.objects.length}</span><button data-action="add-object"${disabled()}>+ 添加</button></div>${seg.objects
                    .map((id) => {
                      const o = obj(id);
                      return o
                        ? `<div class="object-card"><button class="object-card-main" data-action="object" data-id="${id}" aria-label="编辑 ${esc(o.name)}"><span class="object-mini-swatch" style="background:${objectLabel(o)?.color}"></span><span><strong>${esc(o.name)}</strong><small>${id} · ${seg.evidence.filter((e) => e.object === id).length} 条证据</small></span></button>${button("unlink", `从当前片段移除 ${o.name}`, "trash", `data-id="${id}"${disabled()}`)}</div>`
                        : "";
                    })
                    .join(
                      "",
                    )}${!seg.objects.length ? '<div class="field-hint">尚未关联对象，可从画面添加。</div>' : ""}<button class="add-after" data-action="add-segment"${disabled()}>+ 在此之后新建片段</button></div>`
                : `<div class="segment-summary">${seg.objects.map((id) => esc(obj(id)?.name)).join("、") || "尚未关联对象"}</div>`
            }</div>`,
        )
        .join("")
    : '<div class="empty-state">暂无驾驶片段<br><button class="text-button" data-action="add-segment">新建第一个片段</button></div>';
  const count = model.segments.filter((s) => s.confirmed).length;
  $("#progress-text").textContent = `${count} / ${model.segments.length}`;
  $("#progress-bar").style.width =
    `${(count / Math.max(1, model.segments.length)) * 100}%`;
}
/** Generated controls consume the same six attribute types and flags as the existing template. */
function attributeField(a, value, binding, scope = "segment") {
  const id = `${scope}-${a.id}`;
  const attr = `id="${id}" aria-label="${esc(a.displayName)}" ${binding} ${a.readonly ? "readonly disabled" : disabled()} ${a.required ? 'aria-required="true"' : ""}`;
  let control;
  if (a.type === "enum") {
    control = `<select ${attr} ${a.optionsMultiple ? "multiple" : ""}><option value="">请选择${esc(a.displayName)}</option>${a.children.map((o) => `<option value="${esc(o.value)}" ${a.optionsMultiple ? ((value || []).includes(o.value) ? "selected" : "") : value === o.value ? "selected" : ""}>${esc(o.displayName)}</option>`).join("")}</select>`;
  } else if (a.type === "boolean") {
    control = `<label class="check-item"><input type="checkbox" ${attr} ${value ? "checked" : ""}>${esc(a.displayName)}</label>`;
  } else if (a.type === "text" || a.type === "json") {
    control = `<textarea ${attr} placeholder="${esc(a.displayName)}">${esc(value ?? a.defaultValue ?? "")}</textarea>`;
  } else {
    control = `<input ${attr} type="${a.type === "date" ? "date" : "number"}" value="${esc(value ?? a.defaultValue ?? "")}" ${a.min !== undefined ? `min="${a.min}"` : ""} ${a.max !== undefined ? `max="${a.max}"` : ""}>`;
  }
  return `<div class="field" data-field="${a.id}">${fieldLabel(a.displayName, a.required, a.readonly ? "只读" : a.unit || "")}${control}</div>`;
}
function renderInspector() {
  const s = current();
  $("#inspector-title").textContent =
    step === "episode" ? "整段信息" : s?.title || "未选择片段";
  $("#scope-caption").textContent =
    step === "episode"
      ? `Episode / ${model.episodeId}`
      : `片段标注 / ${s?.id || "—"}`;
  $("#segment-status").className = `badge ${s?.confirmed ? "green" : "orange"}`;
  $("#segment-status").textContent = model.submitted
    ? "已提交"
    : s?.confirmed
      ? "已确认"
      : "待确认";
  $("#workflow-header").innerHTML = steps
    .map(
      ([key, label]) =>
        `<button class="workflow-step ${step === key ? "active" : ""} ${s && stepComplete(s, key) ? "complete" : ""}" data-action="step" data-step="${key}">${label}${s && stepComplete(s, key) ? " ✓" : ""}</button>`,
    )
    .join("");
  $("#workflow-header").hidden = step === "episode";
  $("#confirm-button").disabled = model.submitted || saving || !s;
  $("#confirm-button").innerHTML =
    (s?.confirmed ? "已确认 · 下一个片段" : "确认此片段") +
    icon(s?.confirmed ? "arrow-right" : "check");
  $("#next-task").innerHTML = model.submitted
    ? "此 Episode 已提交，当前仅可查看。"
    : `下一步：<strong>${{ range: "关联观察证据", evidence: "填写语言语义", language: "核对来源并人工确认", review: "确认后继续下一片段", episode: "返回驾驶片段继续标注" }[step]}</strong>`;
  if (!s && step !== "episode") {
    $("#inspector-scroll").innerHTML =
      '<div class="empty-state">新建片段后开始标注。</div>';
    return;
  }
  const body =
    step === "episode"
      ? episodeForm()
      : step === "range"
        ? rangeForm(s)
        : step === "evidence"
          ? evidenceForm(s)
          : step === "review"
            ? reviewForm(s)
            : languageForm(s);
  $("#inspector-scroll").innerHTML = body;
  document
    .querySelectorAll(".sidebar-tabs button")
    .forEach((b, i) =>
      b.classList.toggle("selected", i === (step === "episode" ? 1 : 0)),
    );
}
function rangeForm(s, withGuide = true) {
  return `${withGuide ? guide("先圈定一段完整驾驶过程", "在行为发生变化的位置划分片段。片段可以短，也可以长；不需要按固定秒数切分。") : ""}<h3 class="section-title">时段范围<button class="text-button" data-action="help">如何划分？</button></h3><div class="time-fields">${["start", "end"].map((k) => `<div class="field">${fieldLabel(`${k === "start" ? "开始" : "结束"}${unit === "frames" ? "帧" : "时间 / 秒"}`, true)}<div class="number-input"><input type="number" aria-label="${k === "start" ? "开始" : "结束"}${unit === "frames" ? "帧" : "时间 / 秒"}" data-boundary="${k}" min="0" max="${unit === "frames" ? frameTimes().length - 1 : totalDuration() / 1000}" step="${unit === "frames" ? 1 : 0.001}" value="${unit === "frames" ? frameAt(s[k]) : (s[k] / 1000).toFixed(3)}"${disabled()}>${button(k === "start" ? "capture-start" : "capture-end", "用当前帧设置" + (k === "start" ? "起点" : "终点"), "target", disabled())}</div></div>`).join("")}</div>${attributeField(template.globalLabels[0].attributes[0], s.values.behavior, 'data-semantic="behavior"')}<div class="readonly-line"><strong>动作数据来源</strong>当前任务未提供轨迹、车速或控制量。此处标记的是人工驾驶语义，不是实际控制信号。</div>${withGuide ? `<button class="button primary field-extra" data-action="step" data-step="evidence">继续：关联证据 ${icon("arrow-right")}</button>` : ""}`;
}
function evidenceForm(s) {
  return `${guide("用“哪一帧、哪个对象”支持标注", "先定位画面，再添加观察证据。用于决策的证据必须早于或等于观察截止时刻；后续画面只能用于回看结果。")}<h3 class="section-title">观察截止时刻<span class="badge purple">防止未来信息泄漏</span></h3><div class="field">${fieldLabel("作为判断依据的最后时刻", true)}<div class="number-input"><input type="number" data-cutoff min="${s.start / 1000}" max="${s.end / 1000}" step=".001" aria-label="观察截止时间" value="${(s.cutoff / 1000).toFixed(3)}"${disabled()}>${button("capture-cutoff", "将当前帧设为观察截止时刻", "target", disabled())}</div><p class="field-hint">播放到更晚时刻不会自动改变观察截止时间。</p></div><h3 class="section-title">观察证据 <button class="text-button" data-action="capture-evidence"${disabled()}>${icon("plus")}引用当前帧</button></h3>${s.evidence.map((e) => `<div class="object-card"><button class="object-card-main" data-action="seek-evidence" data-id="${e.id}">${icon("camera")}<span><strong>${cameras[e.camera]} · ${time(e.time)}</strong><small>${esc(obj(e.object)?.name || "场景证据")} · ${e.time > s.cutoff ? "晚于截止时刻" : "可用于当前判断"}</small></span></button>${button("remove-evidence", "移除此证据", "trash", `data-id="${e.id}"${disabled()}`)}</div>`).join("") || '<div class="empty-state">当前片段还没有观察证据。</div>'}<hr class="section-divider"><h3 class="section-title">关键对象 ${s.objects.length}<button class="text-button" data-action="add-object"${disabled()}>${icon("plus")}添加对象</button></h3>${s.objects
    .map((id) => {
      const o = obj(id);
      return o
        ? `<div class="object-detail-card"><div class="object-detail-head"><i class="object-mini-swatch" style="background:${objectLabel(o)?.color}"></i><div>${esc(o.name)}<small>${id} · ${esc(objectLabel(o)?.displayName)}</small></div>${button("object", `编辑 ${o.name}`, "chevron-right", `data-id="${id}"`)}</div></div>`
        : "";
    })
    .join(
      "",
    )}<div class="readonly-line">同一对象跨片段复用 ID。移除关联只影响当前片段；对象位置按“相机 + 帧”记录，不复制其他时刻的框。</div><button class="button primary field-extra" data-action="step" data-step="language">继续：填写语言 ${icon("arrow-right")}</button>`;
}
function languageForm(s, withGuide = true) {
  return `${withGuide ? guide("先写“看到什么”，再写“建议做什么”", "事实描述只写可观察内容；建议动作需要引用证据。若不能判断，直接写明不确定性，不补造驾驶意图。") : ""}<div class="section-title">语言标注 <button class="text-button" data-action="template">${icon("layers")}模板字段</button></div><div class="fact-type"><span class="selected">观察事实</span><span>建议动作</span><span>证据依据</span></div>${template.globalLabels[0].attributes
    .filter((a) => ["observation", "instruction", "reason"].includes(a.id))
    .map((a) => attributeField(a, s.values[a.id], `data-semantic="${a.id}"`))
    .join(
      "",
    )}<div class="evidence-list">${s.evidence.map((e) => `<button class="evidence-chip" data-action="seek-evidence" data-id="${e.id}">${icon("link")}${e.id} · ${cameras[e.camera]} · ${(e.time / 1000).toFixed(1)}s</button>`).join("")}</div><div class="field-hint">证据截止 ${time(s.cutoff)} · 建议动作来源：人工标注 · 实际动作流：未提供</div><details class="qa-optional" ${s.qa.length ? "open" : ""}><summary>补充预测 / 问答 <span class="muted">${demoTask ? "感知 / 预测 / 规划必填" : "可选"}</span></summary>${attributeField(
    template.globalLabels[0].attributes.find((a) => a.id === "prediction"),
    s.values.prediction,
    'data-semantic="prediction"',
  )}<p class="field-hint">预测表达可能发生的变化；结果回看不能当作当时已知事实。问答是该片段的补充记录。</p>${s.qa.map((q, i) => `<div class="question-card"><div class="question-head"><span class="question-kind">${esc(q.id || `Q${i + 1}`)}</span>${button("remove-qa", "删除此问答", "trash", `data-id="${q.id}"${disabled()}`)}</div>${demoTask ? `<label class="field">${fieldLabel("问答类型", true)}<select data-qa="kind" data-id="${q.id}" aria-label="问答类型"${disabled()}>${["感知问答", "预测问答", "规划问答"].map((kind) => `<option ${kind === q.kind ? "selected" : ""}>${kind}</option>`).join("")}</select></label><label class="field">${fieldLabel("前置问答 ID")}<input data-qa="dependsOn" data-id="${q.id}" aria-label="前置问答 ID" value="${esc((q.dependsOn ?? []).join(", "))}" placeholder="例如 Q11, Q12；感知可留空"${disabled()}></label>` : ""}<label class="field">${fieldLabel("问题", true)}<textarea data-qa="question" data-id="${q.id}"${disabled()}>${esc(q.question)}</textarea></label><label class="field">${fieldLabel("答案", true)}<textarea data-qa="answer" data-id="${q.id}"${disabled()}>${esc(q.answer)}</textarea></label><span class="field-source">观察时刻 ${time(q.time)} · 引用当前片段证据</span></div>`).join("")}<button class="text-button" data-action="add-qa"${disabled()}>${icon("plus")}添加一组问答</button></details>${withGuide ? `<button class="button primary" data-action="step" data-step="review">继续：核对来源 ${icon("arrow-right")}</button>` : ""}`;
}
function reviewForm(s, withGuide = true) {
  const found = issuesForSegment(s, model, { includeConfirmation: false });
  return `${withGuide ? guide("人工确认的是一条可追溯的标注", "自动检查只校验完整性和时间关系，不能替代对画面事实、预测和建议动作的人工判断。") : ""}<h3 class="section-title">人工核对</h3>${[
    [
      "grounded",
      "语言描述与观察证据一致",
      "对象、动作和场景可以从关联画面中核对。",
    ],
    [
      "noFuture",
      "判断依据没有使用未来信息",
      "描述与建议依据仅来自观察截止时刻及之前。",
    ],
    [
      "source",
      "建议动作与采集动作已区分",
      "当前仅为语言监督，不将人工建议伪装成实际控制量。",
    ],
  ]
    .map(
      ([key, title, hint]) =>
        `<label class="check-item"><input type="checkbox" data-check="${key}" ${s.checks[key] ? "checked" : ""}${disabled()}><span>${title}<small>${hint}</small></span></label>`,
    )
    .join(
      "",
    )}<hr class="section-divider"><h3 class="section-title">完整性检查 <button class="text-button" data-action="check">全部片段</button></h3>${
    found
      .filter(
        (i) =>
          i.field !== "grounded" &&
          i.field !== "noFuture" &&
          i.field !== "source",
      )
      .map((issue) => issueHtml(issue))
      .join("") ||
    `<div class="completed-line">${icon("check")}必填字段与证据时间关系已通过</div>`
  }<label class="field">${fieldLabel("需要复核的问题", false, "可选")}<textarea data-review placeholder="例如：交通信号受遮挡，无法确认当前状态。"${disabled()}>${esc(s.review)}</textarea></label>`;
}
function episodeForm() {
  if (demoTask)
    return `<h3 class="section-title">道路环境</h3>${template.globalLabels[1].attributes.map((a) => attributeField(a, model.context[a.id], `data-context="${a.id}"`, "episode")).join("")}<div class="readonly-line">${esc(model.source.notice)}<br>六相机、40组真实关键帧；真实时间戳、标定与位姿随结果导出。<br>控制信号未提供。</div>`;
  return `${guide("整段信息只填写一次", "维护此 Episode 共有的环境与任务上下文；片段内只补充局部变化。")}<h3 class="section-title">道路环境 <button class="text-button" data-action="template">标签模板</button></h3>${template.globalLabels[1].attributes.map((a) => attributeField(a, model.context[a.id], `data-context="${a.id}"`, "episode")).join("")}<div class="readonly-line"><strong>可用数据</strong>6 路环视布局 · 4 路可用图像 · 16 组观察帧<br>实际动作流、轨迹、车速：未提供<br>LiDAR：16 组原始 PCD · 支持 3D 与顶视<br><br>示例时间轴用于体验交互，不代表素材的真实采样率。方向为示例通道映射，实际接入需核对标定。</div>`;
}
function issueHtml(issue) {
  return `<button class="issue-card ${issue.level === "warning" ? "warning" : ""}" data-action="locate-issue" data-id="${issue.segment || ""}" data-step="${issue.step}" data-field="${issue.field}"><span class="issue-icon">${icon("alert")}</span><span><strong>${issue.segment || "Episode"} · ${esc(issue.message)}</strong><small>点击定位到${{ range: "片段范围", evidence: "观察证据", language: "语言标注", review: "人工核对", episode: "整段信息" }[issue.step] || "相关位置"}</small></span></button>`;
}
function renderMedia() {
  document
    .querySelectorAll('[data-action="camera-layout"]')
    .forEach((b) =>
      b.classList.toggle("selected", b.dataset.layout === layout),
    );
  const index = frame();
  // Follow the segment under the playhead, preserving per-segment unlink semantics.
  const observedSegment = demoTask
    ? model.segments.find(
        (segment) => currentMs >= segment.start && currentMs <= segment.end,
      )
    : current();
  const observedObjects =
    observedSegment?.objects.map(obj).filter(Boolean) ?? [];
  $("#main-image").src = frameSource(camera, index);
  $("#main-image").alt = `${cameras[camera]} 第 ${index} 帧观察画面`;
  $("#camera-caption").textContent = cameras[camera];
  $("#frame-stamp").textContent = `${cameras[camera]} · 第 ${index} 帧`;
  const sideCameras =
    mainSensor === "scene"
      ? [0, 4, 3, 2, 5, 1]
      : [0, 4, 3, 2, 5].map((id) => (id === camera ? 1 : id));
  $("#camera-strip").innerHTML = sideCameras
    .map((i, slot) => {
      const name = cameras[i],
        available = demoTask || i < 4;
      const frames = observedObjects
        .flatMap((o) =>
          o.frames
            .filter((f) => f.camera === i && Math.abs(f.time - currentMs) < 10)
            .map(
              (f) =>
                `<span class="thumbnail-object" style="--object-color:${objectLabel(o)?.color};left:${f.x}%;top:${f.y}%;width:${f.w}%;height:${f.h}%"></span>`,
            ),
        )
        .join("");
      return `<button class="camera-thumb ${available ? "" : "missing"}" data-action="camera" data-camera="${i}" aria-label="切换 ${name}" title="${available ? "源 CAM " + String(i).padStart(2, "0") + " · 点击在主窗口播放" : "尚无此方向图像"}" ${available ? "" : "disabled"} style="grid-column:${slot < 3 ? 1 : 3};grid-row:${(slot % 3) + 1}">${available ? `<img src="${frameSource(i, index)}" alt="${name}视角预览">${$("#show-boxes").checked ? frames : ""}` : `<div class="missing-camera">${icon("camera")}<strong>${name}</strong><small>暂无对应图像</small></div>`}<span class="camera-caption">${name}${available ? " · CAM " + String(i).padStart(2, "0") : ""}</span></button>`;
    })
    .join("");
  const mainSlot = $("#main-view-slot"),
    sceneSlot = $("#scene-preview-slot"),
    image = $("#image-stage"),
    scene = $("#lidar-panel");
  if (mainSensor === "scene") {
    if (scene.parentElement !== mainSlot) mainSlot.append(scene);
    image.hidden = true;
    sceneSlot.hidden = true;
  } else {
    if (image.parentElement !== mainSlot) mainSlot.append(image);
    if (scene.parentElement !== sceneSlot) sceneSlot.append(scene);
    image.hidden = false;
    sceneSlot.hidden = false;
  }
  $("#lidar-panel").classList.toggle("scene-is-main", mainSensor === "scene");
  $("#scene-promote").hidden = mainSensor === "scene";
  pointCloud.setFrame(index);
  const s = current();
  const show = $("#show-boxes").checked;
  $("#box-layer").innerHTML =
    show && s
      ? observedObjects
          .map((o) => {
            const id = o.id;
            const f = o?.frames.find(
              (f) => f.camera === camera && Math.abs(f.time - currentMs) < 10,
            );
            return f
              ? `<button class="object-box" data-action="object" data-id="${id}" aria-label="${esc(o.name)} · ${id} · 人工示例框" style="--object-color:${objectLabel(o)?.color};left:${f.x}%;top:${f.y}%;width:${f.w}%;height:${f.h}%"><span>${esc(o.name)} · ${id}</span></button>`
              : "";
          })
          .join("")
      : "";
  $("#player-time").innerHTML =
    `${time(currentMs)} <span>/ ${time(totalDuration())}</span>`;
  $("#playhead").value = currentMs;
  $("#frame-readout").textContent = `帧 ${index} / ${frameTimes().length - 1}`;
  $("#play-button").innerHTML = icon(playing ? "pause" : "play");
  $("#play-button").setAttribute(
    "aria-label",
    playing ? "暂停图像序列" : "播放图像序列",
  );
  $("#drawing-hint").hidden = !drawing;
  $("#image-stage").style.cursor = drawing ? "crosshair" : "";
  $("#image-stage").classList.toggle("drawing", drawing);
}
function renderTimeline() {
  const scroll = $("#timeline-scroll");
  const width = (Math.max(500, scroll.clientWidth - 125) * zoom) / 100;
  $("#timeline-sheet").style.width = `${width + 125}px`;
  const pos = (ms) => `${(ms / totalDuration()) * 100}%`;
  const head = `<i class="playhead-line" style="left:${pos(currentMs)}"></i>`;
  const track = (name, body, cls = "") =>
    `<div class="timeline-row ${cls}"><div class="timeline-label">${name}</div><div class="timeline-track" data-seek>${body}${head}</div></div>`;
  let html = track(
    "标注图层",
    [
      0,
      totalDuration() / 4,
      totalDuration() / 2,
      (totalDuration() * 3) / 4,
      totalDuration(),
    ]
      .map(
        (t) =>
          `<span class="ruler-tick" style="left:${pos(t)}">${unit === "frames" ? `${frameAt(t)} 帧` : `${(t / 1000).toFixed(demoTask ? 3 : 0)} s`}</span>`,
      )
      .join(""),
    "ruler",
  );
  html += track(
    "驾驶片段 " + model.segments.length,
    unit === "frames"
      ? `<div class="frame-grid">${frameTimes()
          .map((ms, i) => {
            const owner = model.segments.find(
              (s) => ms >= s.start && ms <= s.end,
            );
            return `<button class="frame-cell ${owner?.id === selected ? "owned" : ""} ${i === frame() ? "current" : ""}" data-action="frame" data-frame="${i}" aria-label="第 ${i} 帧${owner ? " · " + esc(owner.title) : ""}" style="width:${width / frameTimes().length}px"></button>`;
          })
          .join("")}</div>`
      : model.segments
          .map(
            (s) =>
              `<button class="segment-bar ${s.id === selected ? "active" : ""} ${s.confirmed ? "done" : ""}" style="left:${pos(s.start)};width:${((s.end - s.start) / totalDuration()) * 100}%" data-action="select-segment" data-id="${s.id}" aria-label="${s.id} ${esc(s.title)} · ${time(s.start)}–${time(s.end)}">${esc(s.title)}</button>`,
          )
          .join(""),
  );
  html += track(
    "相机 / LiDAR",
    `<div class="sensor-frame-track">${frameTimes()
      .map(
        (_, i) =>
          `<button data-action="frame" data-frame="${i}" aria-label="定位传感器第 ${i} 帧" class="sensor-frame ${i === frame() ? "current" : ""}" title="图像组 / LiDAR 帧 ${i}"></button>`,
      )
      .join("")}</div>`,
  );
  const s = current();
  html += track(
    "观察证据",
    s?.evidence.length
      ? s.evidence
          .map(
            (e) =>
              `<button class="timeline-evidence" style="left:${pos(e.time)}" data-action="seek-evidence" data-id="${e.id}" title="${e.id} ${cameras[e.camera]} ${time(e.time)}" aria-label="定位证据 ${e.id}"></button>`,
          )
          .join("")
      : '<span class="track-empty">添加观察帧后在此显示</span>',
  );
  html += track(
    "语言记录",
    s && s.values.observation
      ? `<button class="language-bar" style="left:${pos(s.start)};width:${((s.end - s.start) / totalDuration()) * 100}%" data-action="step" data-step="language">${s.id} · 观察 / 建议 / 依据</button>`
      : '<span class="track-empty">尚未填写语言记录</span>',
  );
  html += track(
    "采集动作流 " + badge("未提供"),
    '<span class="track-empty">无轨迹或控制数据，不生成替代曲线</span>',
  );
  $("#timeline-sheet").innerHTML = html;
  $("#timeline-time").textContent =
    unit === "frames" ? `当前第 ${frame()} 帧` : `当前 ${time(currentMs)}`;
  $("#zoom-label").textContent = `${zoom}%`;
  document.querySelectorAll("[data-action=unit]").forEach((b) => {
    b.classList.toggle("selected", b.dataset.unit === unit);
    b.setAttribute("aria-pressed", String(b.dataset.unit === unit));
  });
}
function renderAll() {
  renderSampleNav();
  renderSidebar();
  renderInspector();
  renderMedia();
  renderTimeline();
  updateHistory();
  fillIcons();
  $("#submit").disabled = model.submitted || saving;
  document.querySelector('[data-action="save"]').disabled =
    saving || model.submitted;
  // 状态更新保留紧凑图标，仅通过提示及可访问名称反馈提交结果。
  const submitLabel = model.submitted ? "已提交审核" : "提交审核";
  $("#submit").title = submitLabel;
  $("#submit").setAttribute("aria-label", submitLabel);
  $("#submit").innerHTML = icon(model.submitted ? "check" : "arrow-up-right");
}
const { showTemplate, showHelp, showAlignment, showCheck, showObject } =
  createSupportSurfaces({
    getModel: () => model,
    current,
    openDrawer,
    button,
    badge,
    guide,
    esc,
    issueHtml,
    obj,
    objectLabel,
    attributeField,
    fieldLabel,
    disabled,
  });
/** Drawers are supporting surfaces; the primary annotation remains in the workbench. */
function openDrawer(title, body, footer = "") {
  pause();
  $("#drawer").innerHTML =
    `<div class="drawer-head"><h2 id="drawer-title">${title}</h2>${button("close-drawer", "关闭", "close")}</div><div class="drawer-body">${body}</div>${footer ? `<div class="drawer-footer">${footer}</div>` : ""}`;
  $("#overlay").hidden = false;
  fillIcons($("#drawer"));
}
function closeDrawer() {
  $("#overlay").hidden = true;
}
function openModal(title, body, footer) {
  pause();
  $("#modal").innerHTML =
    `<div class="drawer-head"><h2 id="modal-title">${title}</h2>${button("close-modal", "关闭", "close")}</div><div class="drawer-body">${body}</div><div class="drawer-footer">${footer}</div>`;
  $("#modal-overlay").hidden = false;
  fillIcons($("#modal"));
}
function addObject() {
  if (!current() || model.submitted) return;
  openDrawer(
    "添加关键对象",
    `<p>只标注与当前驾驶行为相关的对象。相同实体复用已有 ID；不同实体需要分别画框。</p><h3>新建对象 · 选择模板标签</h3>${template.labels.map((l) => `<button class="task-card" data-action="choose-label" data-id="${l.id}"><i class="object-mini-swatch" style="background:${l.color}"></i><div><strong>${l.displayName}</strong><small>矩形框 · ${l.attributes.length} 项标签属性</small></div>${icon("chevron-right")}</button>`).join("")}<h3>关联已有对象</h3>${model.objects.map((o) => `<button class="task-card ${current().objects.includes(o.id) ? "active" : ""}" data-action="associate" data-id="${o.id}" ${current().objects.includes(o.id) ? "disabled" : ""}><div><strong>${o.id} · ${esc(o.name)}</strong><small>${current().objects.includes(o.id) ? "已关联当前片段" : "仅关联对象身份，需核对本片段的观察证据"}</small></div>${icon("link")}</button>`).join("")}`,
  );
}
function startDraw(labelId, existing = null) {
  if (model.submitted) return;
  closeDrawer();
  mainSensor = "camera";
  layout = "main";
  drawLabel = labelId;
  drawExisting = existing;
  drawing = true;
  if (currentMs < current().start || currentMs > current().end)
    currentMs = Math.min(lastFrameTime(), frameTime(frameAt(current().start)));
  renderMedia();
  notify(
    `在 ${cameras[camera]} 当前画面拖动，绘制${template.labels.find((l) => l.id === labelId)?.displayName}范围。`,
  );
}
function pause() {
  playing = false;
  clearTimeout(playTimer);
  playTimer = null;
  if ($("#play-button")) $("#play-button").innerHTML = icon("play");
}
function seek(ms) {
  currentMs = frameTime(frameAt(Math.max(0, Math.min(lastFrameTime(), ms))));
  renderMedia();
  renderTimeline();
}
/** Reschedule from the current playhead; view operations must not retain a stale next frame. */
function schedulePlayback() {
  clearTimeout(playTimer);
  if (!playing) return;
  const index = frame(),
    s = current();
  const next = frameTime(index + 1);
  const repeat =
    loop && s && (next > s.end || index === frameTimes().length - 1);
  if (index === frameTimes().length - 1 && !repeat) {
    pause();
    renderMedia();
    return;
  }
  // Loop boundaries use the last actual interval instead of fabricating a new sample.
  const delay = repeat
    ? frameTime(index) - frameTime(Math.max(0, index - 1)) || 500
    : next - currentMs;
  playTimer = setTimeout(
    () => {
      seek(repeat ? frameTime(frameAt(s.start)) : next);
      schedulePlayback();
    },
    delay / Number($("#playback-speed").value),
  );
}
/** Toggle continuous keyframe playback without changing annotation state. */
function play() {
  if (playing) {
    pause();
    return;
  }
  playing = true;
  schedulePlayback();
  renderMedia();
}
function download(name, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
function attemptConfirm() {
  const s = current();
  if (!s || model.submitted) return;
  if (s.confirmed) {
    const next = model.segments.find(
      (seg) => !seg.confirmed && seg.id !== s.id,
    );
    if (next) {
      selectSegment(next.id);
      step = "range";
      renderInspector();
    } else showCheck();
    return;
  }
  const issues = issuesForSegment(s, model, { includeConfirmation: false });
  const errors = issues.filter((i) => i.level === "error");
  if (errors.length) {
    step = errors[0].step;
    renderInspector();
    notify(`${s.id}：${errors[0].message}`);
    return;
  }
  change(() => {
    s.confirmed = true;
  });
  notify(`${s.id} 已完成人工确认。`);
}
function submit() {
  const errors = allIssues(model).filter((i) => i.level === "error");
  if (errors.length) {
    showCheck();
    return;
  }
  openModal(
    "提交本次标注",
    `<p>本次提交 ${model.segments.length} 个驾驶片段、${model.objects.length} 个对象及 ${model.segments.reduce((n, s) => n + s.evidence.length, 0)} 条观察证据。</p><div class="drawer-note">监督类型：语言与行为语义<br>实际动作流：未提供<br>提交后锁定当前标注，进入人工审核。</div>${model.segments
      .filter((s) => s.review)
      .map(
        (s) =>
          `<div class="field-hint">${s.id} 复核说明：${esc(s.review)}</div>`,
      )
      .join("")}`,
    `<button class="button" data-action="close-modal">返回核对</button><button class="button primary" data-action="commit-submit">确认提交</button>`,
  );
}
/** Delegation keeps all visible controls attached after form and timeline rerenders. */
document.addEventListener("click", (event) => {
  const b = event.target.closest("[data-action]");
  if (!b || b.disabled) return;
  const a = b.dataset.action,
    s = current();
  if (!["step", "select-segment", "camera"].includes(a)) group = null;
  switch (a) {
    case "step":
      step = b.dataset.step;
      renderInspector();
      break;
    case "select-segment":
      selectSegment(b.dataset.id);
      break;
    case "segments-tab":
      step = "range";
      renderInspector();
      break;
    case "episode-tab":
      step = "episode";
      renderInspector();
      break;
    case "template":
      showTemplate();
      break;
    case "help":
      showHelp();
      break;
    case "sensor-layout":
      document.querySelector(".observation-column").dataset.layout =
        b.dataset.layout;
      document
        .querySelectorAll('[data-action="sensor-layout"]')
        .forEach((el) => el.classList.toggle("selected", el === b));
      if (b.dataset.layout === "cameras" || b.dataset.layout === "fusion") {
        layout = "grid";
        renderMedia();
      }
      break;
    case "lidar-top":
      pointCloud.command("view", "top");
      break;
    case "lidar-perspective":
      pointCloud.command("view", "perspective");
      break;
    case "lidar-reset":
      pointCloud.command("reset");
      break;
    case "sensor-info":
      showSensorInfo();
      break;
    case "alignment":
      showAlignment();
      break;
    case "close-drawer":
      closeDrawer();
      break;
    case "close-modal":
      $("#modal-overlay").hidden = true;
      break;
    case "check":
      showCheck();
      break;
    case "save":
      if (demoTask) {
        void persistSample();
        break;
      }
      saved = JSON.stringify(model);
      updateSave();
      notify("草稿已暂存于当前设计会话。");
      break;
    case "undo":
      if (history.length && !model.submitted) {
        future.push(JSON.stringify(model));
        model = JSON.parse(history.pop());
        renderAll();
        notify("已撤销上一步标注修改。");
      }
      break;
    case "redo":
      if (future.length && !model.submitted) {
        history.push(JSON.stringify(model));
        model = JSON.parse(future.pop());
        renderAll();
        notify("已重做标注修改。");
      }
      break;
    case "submit":
      submit();
      break;
    case "commit-submit":
      if (demoTask) {
        void persistSample(true);
        break;
      }
      model.submitted = true;
      saved = JSON.stringify(model);
      $("#modal-overlay").hidden = true;
      closeDrawer();
      renderAll();
      notify("已提交审核，当前标注已锁定。");
      break;
    case "theme":
      document.documentElement.dataset.theme =
        document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      break;
    case "camera":
      mainSensor = "camera";
      layout = "main";
      camera = Number(b.dataset.camera);
      renderMedia();
      break;
    case "focus-front":
      mainSensor = "camera";
      camera = 1;
      renderMedia();
      break;
    case "focus-scene":
      mainSensor = "scene";
      renderMedia();
      break;
    case "camera-layout":
      layout = b.dataset.layout;
      document
        .querySelectorAll("[data-action=camera-layout]")
        .forEach((el) =>
          el.classList.toggle("selected", el.dataset.layout === layout),
        );
      renderMedia();
      break;
    case "play":
      play();
      break;
    case "previous-frame":
      pause();
      seek(frameTime(frame() - 1));
      break;
    case "next-frame":
      pause();
      seek(frameTime(frame() + 1));
      break;
    case "loop":
      loop = !loop;
      b.classList.toggle("selected", loop);
      schedulePlayback();
      break;
    case "unit":
      unit = b.dataset.unit;
      renderTimeline();
      renderInspector();
      break;
    case "zoom-in":
    case "zoom-out":
      zoom = Math.max(100, Math.min(400, zoom + (a === "zoom-in" ? 25 : -25)));
      renderTimeline();
      break;
    case "pan-left":
    case "pan-right":
      $("#timeline-scroll").scrollLeft +=
        (a === "pan-left" ? -1 : 1) * $("#timeline-scroll").clientWidth * 0.6;
      break;
    case "frame":
      pause();
      seek(frameTime(Number(b.dataset.frame)));
      break;
    case "capture-start":
    case "capture-end":
      if (s)
        editSegment(
          (seg) => (seg[a === "capture-start" ? "start" : "end"] = currentMs),
        );
      break;
    case "capture-cutoff":
      if (s) editSegment((seg) => (seg.cutoff = currentMs));
      break;
    case "add-segment":
      if (model.submitted) break;
      if (s && s.end >= totalDuration()) {
        notify("已到序列结尾，请先调整当前片段结束时间。");
        break;
      }
      change((m) => {
        const start = s ? s.end + 1 : 0;
        const id = `A${String(Math.max(0, ...m.segments.map((x) => Number(x.id.slice(1)))) + 1).padStart(2, "0")}`;
        m.segments.push({
          id,
          start,
          end: Math.min(totalDuration(), start + 1500),
          title: "未选择驾驶行为",
          confirmed: false,
          cutoff: start,
          objects: [],
          evidence: [],
          values: {},
          qa: [],
          checks: { grounded: false, noFuture: false, source: false },
          review: "",
        });
        selected = id;
        currentMs = frameTime(frameAt(start));
        step = "range";
      });
      notify("新片段从上一片段结束后 0.001 秒开始，请核对终点。");
      break;
    case "remove-segment":
      if (!s || model.submitted) break;
      openModal(
        `删除 ${s.id}？`,
        `<p>删除此驾驶片段及其语言记录、证据引用；全局对象和其他片段保留。可通过撤销恢复。</p>`,
        `<button class="button" data-action="close-modal">取消</button><button class="button primary" data-action="confirm-remove">删除片段</button>`,
      );
      break;
    case "confirm-remove":
      change((m) => {
        m.segments = m.segments.filter((x) => x.id !== selected);
        selected = m.segments[0]?.id;
      });
      $("#modal-overlay").hidden = true;
      break;
    case "confirm":
      attemptConfirm();
      break;
    case "add-object":
    case "draw":
      addObject();
      break;
    case "select-tool":
      drawing = false;
      drawExisting = null;
      renderMedia();
      break;
    case "choose-label":
      startDraw(b.dataset.id);
      break;
    case "associate":
      editSegment((seg) => {
        if (!seg.objects.includes(b.dataset.id)) seg.objects.push(b.dataset.id);
      });
      closeDrawer();
      notify("对象已关联，请核对本片段内的观察证据。");
      break;
    case "unlink":
      editSegment((seg) => {
        seg.objects = seg.objects.filter((id) => id !== b.dataset.id);
        seg.evidence = seg.evidence.filter((e) => e.object !== b.dataset.id);
      });
      notify("已从当前片段移除对象与证据引用，可撤销。");
      break;
    case "object":
      showObject(b.dataset.id);
      break;
    case "redraw":
      startDraw(obj(b.dataset.id).labelId, b.dataset.id);
      break;
    case "capture-evidence":
      if (!s) break;
      if (currentMs < s.start || currentMs > s.end) {
        notify("请先将播放头移入当前片段。");
        break;
      }
      if (currentMs > s.cutoff) {
        notify("当前帧晚于观察截止时刻，请先核对截止时间。");
        break;
      }
      if (
        s.evidence.some(
          (e) => e.time === currentMs && e.camera === camera && !e.object,
        )
      ) {
        notify("当前相机与时刻已有关联证据。");
        break;
      }
      editSegment((seg) =>
        seg.evidence.push({
          id: `E${Date.now().toString().slice(-5)}`,
          camera,
          time: currentMs,
        }),
      );
      notify("已引用当前观察帧。");
      break;
    case "remove-evidence":
      editSegment(
        (seg) =>
          (seg.evidence = seg.evidence.filter((e) => e.id !== b.dataset.id)),
      );
      break;
    case "seek-evidence":
      {
        const e = s?.evidence.find((e) => e.id === b.dataset.id);
        if (e) {
          camera = e.camera;
          pause();
          seek(e.time);
        }
      }
      break;
    case "seek-object-frame":
      {
        const f = obj(b.dataset.id)?.frames[Number(b.dataset.frameIndex)];
        if (f) {
          camera = f.camera;
          pause();
          seek(f.time);
          closeDrawer();
        }
      }
      break;
    case "add-qa":
      editSegment((seg) =>
        seg.qa.push({
          id: `Q${Math.max(0, ...seg.qa.map((q) => Number(q.id.slice(1)) || 0)) + 1}`,
          kind: "感知问答",
          dependsOn: [],
          time: seg.cutoff,
          question: "",
          answer: "",
        }),
      );
      break;
    case "remove-qa":
      editSegment(
        (seg) => (seg.qa = seg.qa.filter((q) => q.id !== b.dataset.id)),
      );
      break;
    case "locate-issue":
      if (b.dataset.id) selected = b.dataset.id;
      step = b.dataset.step;
      closeDrawer();
      renderAll();
      setTimeout(() => {
        const target = $("#inspector-scroll").querySelector(
          `[data-field="${b.dataset.field}"]`,
        );
        if (target)
          $("#inspector-scroll").scrollTop =
            target.offsetTop - $("#inspector-scroll").offsetTop - 10;
      }, 0);
      break;
    case "retry-demo":
      void initializeDemo();
      break;
    case "export-result":
      if (demoTask)
        download(`${model.episodeId}-annotation.json`, exportSample(model));
      break;
    case "export-template":
      download("driving-vla-template.json", template);
      break;
  }
});
function processField(target, eventType) {
  const s = current();
  const grouping =
    eventType === "input"
      ? `${target.dataset.semantic || target.dataset.context || target.dataset.objectAttribute || target.dataset.qa || "text"}:${target.dataset.id || selected}`
      : null;
  if (
    (target.dataset.boundary || target.hasAttribute("data-cutoff")) &&
    target.value === ""
  )
    return;
  if (target.dataset.semantic) {
    const key = target.dataset.semantic;
    editSegment(
      (seg) => {
        seg.values[key] = target.value;
        if (key === "behavior") seg.title = target.value || "未选择驾驶行为";
      },
      { groupId: grouping, render: false },
    );
    renderSidebar();
    renderTimeline();
    fillIcons();
  } else if (target.dataset.boundary) {
    editSegment(
      (seg) =>
        (seg[target.dataset.boundary] =
          unit === "frames" &&
          target.dataset.boundary === "end" &&
          Number(target.value) === frameTimes().length - 1
            ? totalDuration()
            : unit === "frames"
              ? frameTime(Number(target.value))
              : Number(target.value) * 1000),
      { groupId: grouping, render: false },
    );
  } else if (target.hasAttribute("data-cutoff")) {
    editSegment((seg) => (seg.cutoff = Number(target.value) * 1000), {
      groupId: grouping,
      render: false,
    });
  } else if (target.dataset.context) {
    change(
      (m) => {
        m.context[target.dataset.context] = target.value;
        m.segments.forEach((s) => (s.confirmed = false));
      },
      { groupId: grouping, render: false },
    );
  } else if (target.dataset.check) {
    editSegment((seg) => (seg.checks[target.dataset.check] = target.checked), {
      render: false,
    });
  } else if (target.hasAttribute("data-review")) {
    editSegment((seg) => (seg.review = target.value), {
      groupId: "review:" + selected,
      render: false,
    });
  } else if (target.dataset.qa) {
    editSegment(
      (seg) => {
        seg.qa.find((q) => q.id === target.dataset.id)[target.dataset.qa] =
          target.dataset.qa === "dependsOn"
            ? target.value.split(/[,，\s]+/).filter(Boolean)
            : target.value;
      },
      { groupId: grouping, render: false },
    );
  } else if (target.dataset.objectAttribute || target.dataset.objectName) {
    const id = target.dataset.id || target.dataset.objectName;
    change(
      (m) => {
        const o = m.objects.find((o) => o.id === id);
        if (target.dataset.objectName) o.name = target.value;
        else o.attributes[target.dataset.objectAttribute] = target.value;
        m.segments
          .filter((s) => s.objects.includes(id))
          .forEach((s) => (s.confirmed = false));
      },
      { groupId: grouping, render: false },
    );
    renderSidebar();
    fillIcons();
  } else if (target.dataset.objectCategory) {
    const o = obj(target.dataset.objectCategory);
    change((m) => {
      o.labelId = target.value;
      o.attributes = {};
      m.segments
        .filter((s) => s.objects.includes(o.id))
        .forEach((s) => (s.confirmed = false));
    });
    showObject(o.id);
  }
  if (s && !["SELECT"].includes(target.tagName)) updateSave();
}
document.addEventListener("input", (e) => {
  if (
    e.target.matches(
      "textarea,input[type=text],input:not([type]),[data-cutoff],[data-boundary]",
    )
  )
    processField(e.target, "input");
});
document.addEventListener("change", (e) => {
  if (e.target.matches("select,[data-boundary],[data-cutoff],[data-check]"))
    processField(e.target, "change");
});
document.addEventListener("focusout", () => {
  group = null;
});
$("#playhead").addEventListener("input", (e) => {
  pause();
  seek(Number(e.target.value));
});
$("#show-boxes").addEventListener("change", renderMedia);
$("#playback-speed").addEventListener("change", () => {
  if (playing) {
    pause();
    play();
  }
});
$("#overlay").addEventListener("click", (e) => {
  if (e.target === $("#overlay")) closeDrawer();
});
$("#modal-overlay").addEventListener("click", (e) => {
  if (e.target === $("#modal-overlay")) $("#modal-overlay").hidden = true;
});
/** Drawn geometry is relative to the actual 16:9 image and limited to the current segment. */
let drawStart = null;
$("#image-stage").addEventListener("pointerdown", (e) => {
  if (
    !drawing ||
    model.submitted ||
    e.button !== 0 ||
    e.target.closest("button")
  )
    return;
  // Prevent native image drag from cancelling the annotation pointer sequence.
  e.preventDefault();
  const rect = e.currentTarget.getBoundingClientRect();
  drawStart = {
    x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)),
    y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)),
  };
  e.currentTarget.setPointerCapture(e.pointerId);
  const box = document.createElement("div");
  box.className = "draw-preview";
  box.id = "draw-preview";
  e.currentTarget.append(box);
});
$("#image-stage").addEventListener("pointermove", (e) => {
  if (!drawStart) return;
  const r = e.currentTarget.getBoundingClientRect();
  const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)),
    y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
  Object.assign($("#draw-preview").style, {
    left: Math.min(x, drawStart.x) + "%",
    top: Math.min(y, drawStart.y) + "%",
    width: Math.abs(x - drawStart.x) + "%",
    height: Math.abs(y - drawStart.y) + "%",
  });
});
$("#image-stage").addEventListener("pointerup", (e) => {
  if (!drawStart) return;
  const r = e.currentTarget.getBoundingClientRect();
  const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)),
    y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
  const box = {
    camera,
    time: currentMs,
    x: Math.min(x, drawStart.x),
    y: Math.min(y, drawStart.y),
    w: Math.abs(x - drawStart.x),
    h: Math.abs(y - drawStart.y),
  };
  drawStart = null;
  $("#draw-preview")?.remove();
  if (box.w < 1 || box.h < 1) {
    notify("框范围过小，请重新绘制。");
    return;
  }
  let id = drawExisting;
  change((m) => {
    if (!id) {
      id = `T${String(Math.max(0, ...m.objects.map((o) => Number(o.id.slice(1)))) + 1).padStart(2, "0")}`;
      const l = template.labels.find((l) => l.id === drawLabel);
      const attrs = {};
      for (const a of l.attributes)
        if (a.defaultValue !== undefined) attrs[a.id] = a.defaultValue;
      m.objects.push({
        id,
        name: `新建${l.displayName}`,
        labelId: drawLabel,
        attributes: attrs,
        frames: [],
      });
    }
    const o = m.objects.find((o) => o.id === id);
    o.frames = o.frames.filter(
      (f) => !(f.camera === camera && f.time === currentMs),
    );
    o.frames.push(box);
    const s = current();
    if (!s.objects.includes(id)) s.objects.push(id);
    if (
      !s.evidence.some(
        (e) => e.object === id && e.camera === camera && e.time === currentMs,
      )
    )
      s.evidence.push({
        id: `E${Date.now().toString().slice(-5)}`,
        camera,
        time: currentMs,
        object: id,
      });
    s.confirmed = false;
  });
  drawing = false;
  renderMedia();
  showObject(id);
  notify("已记录当前帧的对象框，请完善模板属性。");
});
$("#image-stage").addEventListener("pointercancel", () => {
  drawStart = null;
  $("#draw-preview")?.remove();
});
$("#timeline-scroll").addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  if (e.shiftKey) {
    pan = { x: e.clientX, left: e.currentTarget.scrollLeft };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    return;
  }
  if (e.target.closest("button")) return;
  const track = e.target.closest("[data-seek]");
  if (track) {
    const r = track.getBoundingClientRect();
    pause();
    seek(((e.clientX - r.left) / r.width) * totalDuration());
  }
});
$("#timeline-scroll").addEventListener("pointermove", (e) => {
  if (pan) e.currentTarget.scrollLeft = pan.left + pan.x - e.clientX;
});
$("#timeline-scroll").addEventListener("pointerup", () => (pan = null));
$("#timeline-scroll").addEventListener("pointercancel", () => (pan = null));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    drawing = false;
    drawStart = null;
    $("#draw-preview")?.remove();
    $("#modal-overlay").hidden = true;
    closeDrawer();
    renderMedia();
    return;
  }
  if (e.target.matches("input,textarea,select")) return;
  if (e.metaKey || e.ctrlKey) {
    if (e.key.toLowerCase() === "z") {
      e.preventDefault();
      document
        .querySelector(`[data-action="${e.shiftKey ? "redo" : "undo"}"]`)
        .click();
    }
    if (e.key.toLowerCase() === "s") {
      e.preventDefault();
      document.querySelector("[data-action=save]").click();
    }
    return;
  }
  if (!$("#overlay").hidden || !$("#modal-overlay").hidden) return;
  if (e.code === "Space") {
    e.preventDefault();
    play();
  }
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    pause();
    seek(frameTime(frame() - 1));
  }
  if (e.key === "ArrowRight") {
    e.preventDefault();
    pause();
    seek(frameTime(frame() + 1));
  }
  if (e.key.toLowerCase() === "b") addObject();
});
/** Derive the upper row from the actual 16:9 image, leaving no vertical letterbox around the view deck. */
function fitViewLayout() {
  const work = $("#workbench"),
    body = $("#observation-body");
  const style = window.getComputedStyle(body),
    deckStyle = window.getComputedStyle($("#view-deck"));
  const innerWidth =
    body.clientWidth -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight);
  if (innerWidth <= 0) return;
  const gap = parseFloat(deckStyle.columnGap) || 0;
  const chrome =
    $(".observation-header").offsetHeight +
    $(".player-controls").offsetHeight +
    parseFloat(style.borderTopWidth);
  const minimumTimeline =
    parseFloat(
      window.getComputedStyle(work).getPropertyValue("--timeline-height-floor"),
    ) || 190;
  const maxHeight = Math.max(100, work.clientHeight - minimumTimeline - chrome);
  const mainWidth = Math.min(
    (innerWidth - 2 * gap) / 1.58,
    (maxHeight * 16) / 9,
  );
  work.style.setProperty("--main-view-width", `${mainWidth}px`);
  work.style.setProperty(
    "--observation-height",
    `${(mainWidth * 9) / 16 + chrome}px`,
  );
}
window.addEventListener("resize", fitViewLayout);
if (typeof ResizeObserver !== "undefined") {
  const viewLayoutObserver = new ResizeObserver(fitViewLayout);
  viewLayoutObserver.observe($("#workbench"));
  viewLayoutObserver.observe($(".observation-header"));
}
window.addEventListener("resize", renderTimeline);
renderAll();
fitViewLayout();
if (demoEnabled) {
  listenForHost();
  void initializeDemo();
}
$("#sample-selector").addEventListener("change", (event) =>
  switchSample(event.target.value),
);

$("#lidar-color").addEventListener("change", (e) =>
  pointCloud.command("color", e.target.value),
);
$("#lidar-grid").addEventListener("change", (e) =>
  pointCloud.command("grid", e.target.checked),
);
$("#lidar-ground").addEventListener("change", (e) =>
  pointCloud.command("ground", e.target.checked),
);
function showSensorInfo() {
  if (demoTask) {
    const f = model.media.frames[frame()];
    openDrawer(
      "真实采集来源与标定",
      `<p>${esc(model.source.notice)}</p><h3>${esc(model.source.sceneName)}</h3><p>scene token: ${esc(model.source.sceneToken)}<br>sample token: ${f.sampleToken}<br>关键帧时间戳: ${f.timestampUs} μs</p><table class="template-table"><tr><th>通道</th><th>实际时间戳 / μs</th></tr>${f.cameras.map((c) => `<tr><td>${c.channel}</td><td>${c.timestampUs}</td></tr>`).join("")}</table><p>同一sample下各传感器使用各自真实时间戳，并非完全同一曝光时刻。相机内外参、各自ego pose、原文件路径和token包含在结果导出中。LiDAR为对应LIDAR_TOP原始点确定性稀疏采样，坐标系为传感器局部坐标；不宣称已完成相机与点云融合。</p>`,
    );
    return;
  }
  openDrawer(
    "传感器与标定信息",
    `<h3>六路环视</h3><table class="template-table"><tr><th>视角位置</th><th>当前来源</th><th>状态</th></tr>${cameras.map((name, i) => `<tr><td>${name}</td><td>${i < 4 ? "camera_image_" + i : "—"}</td><td>${i < 4 ? "方向为示例映射" : "暂无图像"}</td></tr>`).join("")}</table><h3>LiDAR 数据</h3><p>16 组原始 PCD，每组约 16 万点；当前显示经过稀疏采样的 24,000 点。三维显示使用源文件 x/y/z 与反射强度，不生成虚构场景。</p><h3>标定与时间同步</h3><p>素材含相机内外参文件，尚未完成方向与车体坐标系核验。画面与点云按相同源编号联动；显示时间为交互示例，不代表真实采样时刻。</p><div class="drawer-note">六视图 + LiDAR 是本次工作区组织方式。完整的数据交付仍需任务约定相机 / LiDAR 标定、时间戳、车辆位姿、轨迹和动作表示，界面布局本身不等于已完成标定融合。</div>`,
  );
}

$("#scene-mode").addEventListener("change", (e) =>
  pointCloud.command("mode", e.target.value),
);
for (const key of ["objects", "boxes", "trajectory", "points"])
  $("#scene-" + key).addEventListener("change", (e) =>
    pointCloud.command("layer", { key, checked: e.target.checked }),
  );
function showSceneObject(o) {
  openDrawer(
    o.trackId === "ego"
      ? "自车模型"
      : o.classType === "Pedestrian"
        ? "行人 · PED-003"
        : "车辆 · " + o.trackId,
    `<h3>三维场景对象</h3><table class="template-table"><tr><th>身份</th><td>${o.trackId}</td></tr><tr><th>类别</th><td>${o.classType === "Pedestrian" ? "行人" : "车辆"}</td></tr><tr><th>长 / 宽 / 高</th><td>${o.size3D.x.toFixed(2)} / ${o.size3D.y.toFixed(2)} / ${o.size3D.z.toFixed(2)} m</td></tr><tr><th>来源</th><td>${o.trackId === "ego" ? "设计示意" : "项目三维场景 demo 标注"}</td></tr></table><p>该场景用于呈现道路、参与者、3D 框与规划轨迹的融合视图。当前相机素材没有对应的完整语义重建与规划流，示例对象不自动写入当前任务标注。</p>`,
  );
}
