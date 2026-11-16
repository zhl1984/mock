/** 配置页面独立语言片段，由模块入口聚合到 multimodal.config。 */
const config = {
  // 预研提示贯穿配置和试跑，避免把模拟结果误读为真实模型能力。
  title: "项目配置与试跑",
  subtitle: "定义输入、输出规范与审核流程，保存后验证当前配置版本。",
  mockNotice:
    "设计预研 · 所有模型、数据集、能力声明及试跑结果均为模拟样例，不调用真实模型。",
  // 版本号由保存状态插值，语言包不预设或递增业务版本。
  version: "配置版本 v{version}",
  unsaved: "有未保存修改",
  saved: "已与保存版本同步",
  save: "保存配置",
  saveHint: "修改配置后需重新保存、试跑并由负责人确认。已运行批次保留原配置。",
  // 输入模式决定数据集及分批单位，视频参数不套用于图片。
  basicsTitle: "基础信息与输入",
  basicsHint: "项目固定一种输入方式；视频按原视频分批，图片按数量分批。",
  projectName: "项目名称",
  projectPlaceholder: "请输入项目名称",
  inputMode: "输入方式",
  image: "图片",
  frames: "视频逐帧",
  clips: "视频片段",
  dataset: "模拟数据集",
  imageDataset: "图片样例集 · image-demo",
  videoDataset: "视频样例集 · video-demo",
  batchSize: "每批图片数",
  batchHint: "正整数，默认 100 张；仅用于图片分批。",
  videoBatch: "视频以原视频为审核批次，全部抽样帧或片段保持同批。",
  frameInterval: "抽帧间隔（秒）",
  clipDuration: "片段时长（秒）",
  // 同时说明尾段与抽样帧边界，避免误读为所有原始帧均已标注。
  videoHint:
    "默认每 1 秒抽帧、每 10 秒切片；无重叠，保留不足时长的尾段。空间结果仅覆盖实际抽样帧。",
  // 能力标识来自父级模型样例，不代表生产服务经过验证。
  modelTitle: "模型与提示词",
  modelHint: "按当前输入方式、空间工具与片段追踪要求选择模拟模型。",
  model: "模拟模型",
  modelPlaceholder: "请选择匹配当前能力要求的模型",
  modelCompatible: "能力匹配（模拟）",
  modelIncompatible: "不匹配：{reason}",
  missingMode: "不支持所选输入方式",
  missingTools: "缺少空间工具：{tools}",
  missingTracking: "不支持片段内追踪",
  missingCapacity: "片段抽样帧数超出模拟容量",
  modelMissing: "请选择可用的模拟模型",
  modelCapacity: "多帧容量上限：{count} 帧（模拟）",
  modelSupports: "输入：{modes}；图形：{tools}",
  prompt: "业务提示词",
  promptPlaceholder:
    "描述标注目标、语义要求及空间对象规则；模型仅补充继承结果的缺失内容。",
  // 片段身份范围独立于提示词，不能通过业务指令跨视频关联。
  promptHint: "提示词不能绕过输出规范；片段内对象身份不延伸到其他片段或视频。",
  // 语义字段与空间规范组合保存，切换展示方式不自动丢弃草稿。
  outputTitle: "输出规范",
  outputHint: "语义与空间结果作为一份组合结果审核；规范随配置版本固定。",
  outputFormat: "语义输出格式",
  text: "自由文本",
  structured: "结构化字段",
  textHint: "自由文本仅决定语义内容格式，空间对象仍遵守下方类别与图形规范。",
  fields: "语义字段",
  addField: "添加字段",
  fieldName: "字段名称",
  fieldNamePlaceholder: "例如 scene_description",
  fieldType: "字段类型",
  fieldText: "文本",
  fieldNumber: "数值",
  fieldEnum: "枚举",
  fieldOptions: "枚举候选值",
  fieldOptionsPlaceholder: "例如 晴天,阴天,雨天",
  fieldRequired: "必填",
  fieldRow: "字段 {index}",
  removeField: "删除字段 {index}",
  noFields: "尚未定义字段，请添加结构化语义字段。",
  // 类别属性以既定字符串契约编辑，由父级处理业务校验。
  categories: "对象类别与属性",
  categoriesHint: "类别独立于传统标签模板；属性填写当前项目允许的属性定义。",
  categoryName: "类别名称",
  categoryNamePlaceholder: "例如 行人",
  categoryAttributes: "类别属性",
  categoryAttributesPlaceholder: "例如 颜色,动作,遮挡状态",
  categoryRow: "类别 {index}",
  addCategory: "添加类别",
  removeCategory: "删除类别 {index}",
  noCategories: "暂无空间对象类别，可按标注需求添加。",
  // 骨骼使用固定点名及连线，禁止把样例能力表述成真实追踪服务。
  tools: "允许的空间图形",
  rectangle: "矩形框",
  polygon: "多边形",
  point: "点",
  skeleton: "骨骼关键点",
  skeletonPoints: "固定关键点名称",
  skeletonPointsPlaceholder: "例如 head,left_hand,right_hand",
  // 连线沿用父级模拟契约的零起始索引，不采用名称拼接协议。
  skeletonEdges: "关键点连接关系",
  skeletonEdgesPlaceholder: "例如 0-1,0-2",
  skeletonHint:
    "点名在项目内固定并以逗号分隔；连线使用从 0 开始的点位索引，例如 0-1,0-2。缺失点表达由后续服务契约确认。",
  // 继承与参考各固定一份已发布来源，不隐式复用旧审核结论。
  sourcesTitle: "历史结果与映射",
  sourcesHint:
    "初始继承保留已有内容；模型参考仅作为上下文。两种用途可分别选择一个固定版本。",
  inheritSource: "初始继承来源",
  referenceSource: "模型参考来源",
  noSource: "不使用来源",
  sourceOption: "{name} · {project} · v{version}",
  traditional: "传统标签 → 独立规范",
  multimodal: "独立规范 → 当前规范",
  noPublished: "暂无已发布来源；未审核结果不可用于继承或参考。",
  sourceAligned: "精确对齐通过（模拟）",
  // 对齐失败提示必须包含禁止提交与明确调整路径，不能只用颜色提示。
  sourceUnaligned:
    "精确对齐失败（模拟）：素材、坐标或时间范围不一致。禁止提交配置及后续审核；请调整输入或明确取消该来源。不会使用最近帧、重投影或自动改为参考。",
  sourceUnavailable: "来源已不可用或未发布，请重新选择。",
  sourceFields: "来源字段：{fields}",
  mappingTitle: "来源 → 目标映射",
  mappingHint:
    "显式填写字段、类别、属性或图形的对应关系；传统标签与独立规范的双向转换由父级模拟校验。映射成功不代表时间与空间已对齐。",
  mappingSource: "来源字段或类别",
  mappingTarget: "目标字段或类别",
  mappingTargetPlaceholder: "选择或填写目标路径，例如 行人.动作",
  mappingRow: "映射 {index}",
  addMapping: "添加映射",
  removeMapping: "删除映射 {index}",
  noMappings: "尚未配置映射；不同规范之间需显式对应，不能静默丢弃内容。",
  inheritedHint:
    "继承内容保留，模型只补充；新任务仍需重新审核，不沿用来源的通过状态。",
  referenceHint: "参考不会自动复制旧字段或对象，也不会转移审核状态。",
  // 成员字段接收既有契约中的名称，不在子组件创建人员或授权。
  teamTitle: "团队与多级审核",
  teamHint:
    "演示角色配置；正式人员目录和权限由后续接口提供，当前输入不会创建或授予真实权限。",
  owner: "负责人",
  annotator: "返修标注人员",
  memberPlaceholder: "请输入成员名称",
  reviewLevels: "审核层级",
  reviewer: "第 {level} 级审核员",
  // 整批与多级审核边界在配置时告知，避免将单条通过误读为发布。
  reviewHint:
    "各级按整批审核，最后一级通过才发布。驳回后整批从第一级重新审核。",
  // 试跑状态由父级提供；任何未保存编辑都不能确认旧试跑。
  trialTitle: "当前版本试跑",
  trialHint:
    "保存 → 模拟试跑 → 负责人确认。通过后才可在任务页正式发起模拟生成。",
  trial: "模拟试跑",
  trialEmpty: "当前配置尚未试跑",
  trialDirty: "草稿已修改，历史试跑不适用于当前草稿。请先保存，再重新试跑。",
  trialIssues: "模拟校验发现 {count} 项问题，请调整配置后重新试跑。",
  trialPassed: "模拟校验通过，等待负责人确认",
  trialConfirmed: "负责人已确认当前配置版本（模拟）",
  trialOutput: "模拟语义输出",
  // 导航只切换当前试跑样本，图形和语义读取相同的样本记录。
  trialSample: "试跑样本（共 {count} 项）",
  trialPreviewReadonly: "只读模拟预览 · 图形不可拖动或修改",
  trialPreviewLabel: "样本 {name} 的只读模拟图形预览，共 {count} 个空间对象。",
  // 旧快照和合法空对象均有明确说明，不补造图形或默认语义。
  trialNoSamples: "本次试跑未返回图形样本，仅展示语义摘要。",
  trialNoObjects: "当前样本没有空间对象，是否符合规范请查看试跑校验信息。",
  trialNoSemantic: "当前样本暂无语义输出，请查看试跑校验信息。",
  confirmTrial: "负责人确认",
  // 负责人姓名来自配置；勾选仅表示模拟确认，不宣称真实身份认证。
  confirmation: "我作为负责人 {owner}，已检查当前版本的模拟结果与校验信息。",
  // 问题键来自父级模拟校验；配置面板不自行制造校验结论。
  unknownIssue: "待处理校验问题：{issue}",
  issues: {
    requiredConfig: "请填写项目名称、数据集及提示词。",
    invalidNumber: "批量数量及审核层级须为正整数，审核最多 5 级。",
    invalidVideo: "抽帧间隔及片段时长必须大于 0。",
    modelCapability: "模型能力或模拟多帧容量不匹配，请调整输入、图形或模型。",
    invalidSchema: "请检查字段名称、类型、枚举、对象类别及重复字段。",
    invalidSkeleton: "骨骼至少需要两个点，连线使用有效点位索引，例如 0-1。",
    reviewersRequired: "请指定负责人、返修人员及每一级审核人员。",
    sourceUnpublished: "继承及参考只允许使用已审核发布的固定版本。",
    sourceUnaligned:
      "继承来源未与当前素材、坐标或时间精确对齐，请调整输入或明确取消继承。",
    mappingRequired: "来源字段或类别不在当前规范中，请完成显式映射。",
  },
  incomplete:
    "请完善项目名称、提示词、成员与审核层级后保存；详细规则由父级校验。",
};

export default config;
