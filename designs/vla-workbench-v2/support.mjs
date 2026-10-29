import { icon } from "./icons.mjs";
import { template, cameras, time, allIssues } from "./model.mjs";
/** Secondary drawers describe the template, provenance and workflow without owning business state. */
export function createSupportSurfaces({
  getModel,
  current,
  openDrawer,
  guide,
  esc,
  issueHtml,
  obj,
  objectLabel,
  attributeField,
  fieldLabel,
  disabled,
}) {
  function showTemplate() {
    openDrawer(
      "驾驶场景标签模板",
      `<p>工作台按项目模板生成标签及属性。这里使用独立的驾驶示例配置，沿用本项目固定结构，不修改已配置的补货模板。</p><div class="drawer-note">模板定义“可以标什么”。片段时间、观察证据、对象引用、确认状态属于标注记录，分别管理。</div><h3>对象标签 · labels</h3><table class="template-table"><thead><tr><th>标签 / 工具</th><th>对应属性</th></tr></thead><tbody>${template.labels.map((l) => `<tr><td><i class="legend-dot" style="background:${l.color}"></i> ${esc(l.displayName)}<br><small>矩形框 · ${l.id}</small></td><td>${l.attributes.map((a) => `${a.required ? '<span class="danger">*</span>' : ""}${a.displayName} <small>${a.type}${a.children.length ? " · " + a.children.map((o) => o.displayName).join(" / ") : ""}</small>`).join("<br>")}</td></tr>`).join("")}</tbody></table><h3>语义与整段标签 · globalLabels</h3><table class="template-table"><thead><tr><th>标签</th><th>属性与填写位置</th></tr></thead><tbody>${template.globalLabels.map((l, i) => `<tr><td>${l.displayName}<br><small>${i === 0 ? "关联当前驾驶片段" : "整段信息，只填一次"}</small></td><td>${l.attributes.map((a) => `${a.required ? '<span class="danger">*</span>' : ""}${a.displayName} <small>${a.type}</small>`).join("<br>")}</td></tr>`).join("")}</tbody></table><h3>沿用的属性规则</h3><p>支持文本、数值、日期、布尔、枚举和 JSON；保留必填、只读、默认值、枚举选项、范围、单位及工具约束。当前模板只显示本任务需要的字段。</p><div class="drawer-note">驾驶语义复用现有 globalLabels 内容结构；“应用到当前片段”的范围由工作台标注记录承载。正式接入时应将模板作用范围纳入任务契约，不能把所有全局属性无差别复制到每个片段。</div>`,
      `<button class="button" data-action="export-template">${icon("download")}导出示例配置</button><button class="button primary" data-action="close-drawer">返回标注</button>`,
    );
  }
  function showHelp() {
    if (getModel().source) {
      openDrawer(
        "两场景40帧演示操作指引",
        `<p>${esc(getModel().source.notice)}</p><div class="drawer-note">顶部仅两个样本，每条40帧、5个片段。第1条100%；第2条前4段已完成80%，A05的第33–40帧留待标注。暂存只保存当前样本；提交后只锁定当前样本。本地保存到项目文件，测试环境在本页会话内保存，刷新恢复部署样例。</div><h3>补完第2条最后20%</h3><ol><li>选择第2条，先查看A01–A04的完整案例，再点A05。</li><li>在“片段”选择保持行驶；播放头定位A05起点（约16.101秒）。</li><li>浏览最后8帧，在“证据”将观察截止设为所用证据的最后时刻，点击“添加对象”，选车辆或行人，在实际画面拖框，填写必填属性。绘框会产生对象证据。</li><li>在“语言”填写可见事实、建议动作及证据依据，展开问答并新增感知、预测、规划三组。规划的前置问答ID填写刚创建的感知/预测ID，逗号分隔。</li><li>在“核对”逐项人工确认，点击“确认此片段”。进度到100%后暂存、检查、提交审核。</li></ol><h3>连续场景演示</h3><p>点击播放可连续查看约20秒的40组真实关键帧；第1条40帧完整，第2条前32帧已有标注。六路相机可切换，3D窗口显示对应真实点云。预测写可能性，规划写建议，不补造控制量。右上“导出当前标注 JSON”包含原始来源、标注及问答依赖。</p><h3>操作技巧</h3><p>可先引用当前帧再画对象框；点击证据可回到画面。文字修改后片段需要重新确认。切换样本保留未保存草稿。空格播放/暂停，左右键逐帧，Ctrl/⌘+S暂存。完整操作手册随项目需求文档提供。</p>`,
        `<button class="button primary" data-action="close-drawer">开始操作</button>`,
      );
      return;
    }
    openDrawer(
      "从零完成一条驾驶 VLA 标注",
      `<p>这类数据把观察画面、语言表达和驾驶动作联系起来。不同任务监督目标不同，先确认当前任务要交付什么。</p><div class="drawer-note"><strong>当前示例的交付目标</strong><br>驾驶片段 + 关键对象 / 观察证据 + 人工语言语义。未提供实际控制流，不能宣称这份标注包含完整的控制动作训练数据。</div>${[
        [
          "确定片段范围",
          "先浏览素材，在行为或关注对象变化的位置划段。填写起点和终点，选择驾驶行为；重叠时由人工调整。",
        ],
        [
          "引用观察证据",
          "将播放头移到判断发生的时刻。在“证据”页设置观察截止时间，引用相机与对象。后续画面不作为当时已知信息。",
        ],
        [
          "标注关键对象",
          "优先选择影响自车行为的参与者或交通设施。复用已有对象 ID；新建时先选模板标签，再在当前画面画框、填写标签属性。",
        ],
        [
          "填写语言",
          "观察事实回答“看到什么”；建议动作回答“应当怎么做”；证据依据回答“由哪些可见信息支持”。可能变化和问答按任务需要补充。",
        ],
        [
          "核对与确认",
          "核对语言和画面一致性、是否使用了未来信息、是否混淆建议与采集动作；无法判断可明确写出限制或标记复核。",
        ],
        [
          "检查后提交",
          "“确认片段”是人工核对，“暂存”是保存草稿，“提交审核”是完成本轮标注。三者分别记录；修改后需要重新确认。",
        ],
      ]
        .map(
          ([title, body], i) =>
            `<div class="help-step"><span class="help-number">${i + 1}</span><div><strong>${title}</strong><p>${body}</p></div></div>`,
        )
        .join(
          "",
        )}<h3>四种内容不要混写</h3><table class="template-table"><tr><th>类型</th><th>示例</th></tr><tr><td>观察事实</td><td>画面左前方可见白色车辆。</td></tr><tr><td>人工预测</td><td>车辆可能继续前行；无法确认时说明不确定性。</td></tr><tr><td>建议动作</td><td>核对信号并持续观察前车。</td></tr><tr><td>采集动作</td><td>实际传感器记录的轨迹、车速、控制量；没有数据就不补造。</td></tr></table><h3>快捷键</h3><p>空格：播放 / 暂停 ← / →：逐帧 B：添加对象 Esc：退出绘制<br>⌘ / Ctrl + Z：撤销 ⌘ / Ctrl + Shift + Z：重做 ⌘ / Ctrl + S：暂存</p><h3>素材说明</h3><p>本原型采用项目内四路图像的示例序列。六路视角位置中四路使用示例通道映射、两路缺失；相机方向仍需标定核验；时间刻度用于体验交互，不代表真实采样率或同步精度。对象框及标注内容是交互示例。</p>`,
      `<button class="button primary" data-action="close-drawer">开始操作</button>`,
    );
  }
  function showAlignment() {
    const s = current();
    if (!s) return;
    openDrawer(
      `${s.id} · 标注关联`,
      `<p>一条语言记录需要能回到它的观察来源与驾驶片段。此处检查的是数据联系，不生成模型预测。</p><div class="data-flow-row">${icon("clock")}<div><strong>驾驶片段 ${s.id} · ${esc(s.title)}</strong><small>${time(s.start)} – ${time(s.end)}</small></div></div><div class="data-flow-row">${icon("eye")}<div><strong>V · ${s.evidence.length} 条观察证据</strong><small>截止 ${time(s.cutoff)} · ${s.evidence.map((e) => `${e.id}: ${cameras[e.camera]} ${time(e.time)}`).join("；") || "暂无证据"}</small></div></div><div class="data-flow-row">${icon("file")}<div><strong>L · 人工语言记录</strong><small>${esc(s.values.observation || "尚未填写观察事实")}</small><small>${esc(s.values.instruction || "尚未填写建议动作")}</small></div></div><div class="data-flow-row">${icon("link")}<div><strong>A · 关联驾驶行为片段</strong><small>行为语义：${esc(s.values.behavior)} · 来源：人工标注</small><small>轨迹 / 控制流未提供，不能映射为实际执行控制量。</small></div></div><div class="drawer-note">实际接入动作流后，应由时间戳、坐标系、采样率及来源对齐；不能仅凭语义标签生成看似真实的速度曲线或轨迹。</div>`,
    );
  }
  function showCheck() {
    const model = getModel();

    const issues = allIssues(model),
      errors = issues.filter((i) => i.level === "error"),
      warnings = issues.filter((i) => i.level === "warning");
    openDrawer(
      "提交前检查",
      `<div class="check-summary">${icon(errors.length ? "alert" : "check")}<div><strong>${errors.length ? `${errors.length} 项需要处理` : "必要检查已通过"}</strong><span>${model.segments.filter((s) => s.confirmed).length} / ${model.segments.length} 片段已确认 · ${warnings.length} 项复核说明</span></div></div><div class="drawer-note">完整性检查不判断语言是否“正确”。仍需人工核对对象、画面和语义，建议动作与实际采集动作来源必须区分。</div>${issues.map(issueHtml).join("") || '<div class="completed-line">所有片段的必填、证据时序与人工确认均已完成。</div>'}<h3>当前任务范围</h3><p>语言监督与片段关联。实际动作流未提供，不作为本示例任务的提交阻断项，也不会在结果中生成控制量。</p>`,
      `<button class="button" data-action="close-drawer">继续标注</button><button class="button primary" data-action="submit" ${errors.length || model.submitted ? "disabled" : ""}>预览并提交</button>`,
    );
  }
  function showObject(id) {
    const model = getModel();

    const o = obj(id);
    if (!o) return;
    const l = objectLabel(o);
    openDrawer(
      `${id} · ${esc(o.name)}`,
      `${guide("对象属性来自标签模板", "修改共享对象属性会影响所有引用它的片段，这些片段需要重新确认。对象框独立按相机和时刻记录。")}<label class="field">${fieldLabel("对象名称", true)}<input data-object-name="${id}" aria-label="对象名称" value="${esc(o.name)}"${disabled()}></label><div class="field">${fieldLabel("标签", true)}<select data-object-category="${id}"${disabled()}>${template.labels.map((l) => `<option value="${l.id}" ${l.id === o.labelId ? "selected" : ""}>${l.displayName}</option>`).join("")}</select></div><div class="property-scope">关联片段：${
        model.segments
          .filter((s) => s.objects.includes(id))
          .map((s) => s.id)
          .join("、") || "暂无"
      }</div>${l.attributes.map((a) => attributeField(a, o.attributes[a.id], `data-object-attribute="${a.id}" data-id="${id}"`, "object")).join("")}<h3>人工框记录</h3>${o.frames.map((f, i) => `<div class="object-card"><button class="object-card-main" data-action="seek-object-frame" data-id="${id}" data-frame-index="${i}">${icon("rectangle")}<span><strong>${cameras[f.camera]} · ${time(f.time)}</strong><small>人工示例框 · 与当前片段的关联独立保存</small></span></button></div>`).join("") || '<div class="empty-state">暂无对象框</div>'}`,
      `<button class="button" data-action="redraw" data-id="${id}"${disabled()}>${icon("rectangle")}补充当前帧框</button><button class="button primary" data-action="close-drawer">完成</button>`,
    );
  }
  return { showTemplate, showHelp, showAlignment, showCheck, showObject };
}
