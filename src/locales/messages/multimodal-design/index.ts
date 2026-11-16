import config from "./config";
import workbench from "./workbench";
export default {
  // 配置与工作台分片拥有独立命名空间，根节点只聚合公共入口文案。
  config,
  ...workbench,
  title: "多模态图像标注",
  subtitle: "从提示词到可审核、可继承的正式标注结果",
  design: "设计预研",
  notice:
    "本地设计模拟 · 模型生成、视频处理及映射均为交互样例，未调用真实模型；不影响已有项目。",
  // 标签只切换浏览面板，已有工作台实例继续保留单份草稿。
  tabs: {
    config: "配置与试跑",
    tasks: "生成任务",
    review: "审核工作台",
    results: "正式结果集",
  },
  // 配置版本指保存快照，不能把未保存草稿表示为新正式版本。
  version: "配置 v{version}",
  tasksCount: "任务批次",
  publishedCount: "已发布版本",
  reviewCount: "待审核批次",
  loading: "正在读取设计快照",
  retry: "重新加载",
  saved: "操作已保存",
  // 跨标签保留单份工作台草稿，外部写入与切批须先明确处理。
  unsavedDraft:
    "工作台有未保存修订；请返回保存，或点击“放弃当前帧修改”后继续操作。",
  unsavedBlocked:
    "请先在工作台保存修订，或明确放弃当前帧修改，再提交、切换批次或重载。",
  returnToDraft: "返回草稿工作台",
  // 原生离页确认只决定丢弃，不触发自动保存或模拟业务成功。
  unsavedLeaveConfirm: "工作台有未保存修订。离开将放弃这些修改，确认离开吗？",
  exported: "已导出结果与素材引用清单",
  back: "返回项目管理",
  entry: "多模态标注预研",
  // 外部入口保持独立样例说明，不与真实数据集建立关联。
  datasetEntry: "标注结果集预研",
  modelEntry: "多模态标注能力预研",
  detachedDataset: "当前展示独立设计样例结果集，未将样例关联到当前生产数据集。",
  type: "图像标注",
  typeDescription: "按提示词生成图片或视频抽样帧的语义、空间对象及轨迹",
  // 错误码显示与领域层保持对应，未知异常仍由编排层回退。
  errors: {
    requiredConfig: "请填写项目名称、数据集及提示词。",
    invalidNumber: "批量数量及审核层级必须为有效正整数，审核最多5级。",
    invalidVideo: "抽帧间隔及片段时长必须大于0。",
    modelCapability: "模型能力或多帧容量不匹配当前输入与空间工具，请调整配置。",
    invalidSchema: "请检查字段名称、类型、枚举、对象类别及重复字段。",
    invalidSkeleton: "骨骼至少需要两个点，连线使用有效点位序号（如0-1）。",
    reviewersRequired: "请为负责人、返修人员及每一级审核指定人员。",
    sourceUnpublished: "只允许选取已审核发布的来源版本。",
    sourceUnaligned:
      "继承来源不能与当前素材、帧或片段精确对齐，请调整来源或明确取消继承。",
    mappingRequired: "来源字段或类别不在当前规范中，请完成显式映射。",
    // 试跑门禁不因 UI 的未保存草稿而伪造确认成功。
    trialRequired: "请先保存有效配置、完成试跑并由负责人确认。",
    invalidTransition: "当前任务状态不允许此操作，请重新检查任务进度。",
    batchNotReady:
      "全批结果尚未就绪，失败、无效字段或冲突未解决前不能提交或通过审核。",
    reasonRequired: "请填写驳回原因。",
    sampleMissing: "样本不存在，请重新加载。",
    batchMissing: "任务不存在，请重新加载。",
    // 结果校验失败时保留工作台输入，用户可以修正后重试保存。
    invalidResult: "结果不符合当前输出规范，请检查字段、图形类别和坐标。",
    scopeInvalid: "范围修改只允许在同一视频片段内应用。",
    nothingToRetry: "当前没有需要重试的失败或无效项。",
    mappingUnsupported:
      "此来源属性或结构不能按当前规则完整转换，请调整映射或明确取消继承。",
    emptySamples: "当前范围没有可处理样本，请选择匹配素材。",
    sourceUnavailable: "来源素材缺失或内容版本变化，请重新确认后运行。",
    missingSeed: "设计样例缺失，请检查mock数据文件。",
    // 冲突恢复仍需显式重载，不能静默覆盖其他页面写入。
    conflict: "数据已被其他页面更新，本次未覆盖；请重新加载后操作。",
    loadFailed: "设计数据加载失败，请重试。",
    saveFailed: "保存失败，输入已保留，请重试。",
  },
  // 任务统计与状态以保存版本为事实，不合并本地编辑中的内容。
  tasks: {
    title: "生成与批次管理",
    description: "图片按数量分批 · 视频按原视频分批 · 整批校验通过才可提交审核",
    create: "按当前配置创建任务",
    empty: "尚未创建任务",
    emptyHint: "在配置页保存、试跑并确认后，即可创建生成任务。",
    batch: "任务批次",
    mode: "输入方式",
    progress: "成功 / 失败 / 总数",
    review: "审核进度",
    status: "状态",
    actions: "操作",
    run: "开始生成",
    stop: "停止",
    resume: "继续生成",
    retry: "重试失败项",
    submit: "整批提交审核",
    open: "进入工作台",
    fail: "模拟一次失败",
    rejection: "驳回原因",
    // 生成说明明确是逐项设计模拟，不承诺真实推理或追踪能力。
    generation:
      "样例模拟逐项生成，不会请求真实模型。停止保留成功项，继续只处理未完成项。",
    failure: "失败或无效结果将阻止整个批次进入审核，支持人工修正或手动重试。",
    levels: "第{level} / {total}级",
    count: "{success} / {failed} / {total}",
    noReview: "尚未进入审核",
    createHint: "创建保留当前配置与素材快照；修改配置不会覆盖已有任务。",
  },
  // 输入方式与状态标签沿用固定契约值，文字只用于界面展示。
  modes: { image: "独立图片", frames: "视频逐帧", clips: "视频片段" },
  status: {
    ready: "待生成",
    running: "生成中",
    stopped: "已停止",
    generated: "待提交",
    review: "审核中",
    rework: "返修中",
    published: "已发布",
  },
  // 历史事件保留业务动作语义，未保存修订不制造操作历史。
  history: {
    "save-config": "保存配置版本",
    trial: "执行设计试跑",
    "confirm-trial": "负责人确认试跑",
    "create-batch": "创建任务批次",
    run: "开始生成",
    stop: "停止生成",
    resume: "继续生成",
    retry: "手动重试",
    "submit-review": "整批提交审核",
    approve: "本级审核通过",
    reject: "整批驳回",
    "edit-sample": "修改标注结果",
    "simulate-failure": "模拟失败案例",
  },
};
