# 页面旁 PRD 内容整理记录

整理日期：2026-11-08。

## 范围和依据

逐份检查 `designs/prd-review-v1/documents/` 下68份Markdown，依据同页最新已确认说明，必要时对照当前页面requirements及实现。仅修改上述目录的Markdown及本报告；不修改manifest、renderer、迭代元数据、业务代码或其他代理文件，不提交Git。

版本口径：未标记业务为v0.8，已标记条目及章节为v0.9。保留整页v0.9归属入口、章节级与段落级标记供主代理迁移；删除混合页重复归属说明和版本范围空章节时，业务条目上的v0.9标记仍保留。VLA后附两场景规则原本未标记，本次不擅自改归v0.9。不运行元数据迁移。

## 实质整理与证据

| 页面文档                                                             | 冲突或重复                                                                                                         | 整理结果与来源                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| rule-create.md、rule-edit.md、rule-detail.md                         | 枚举关闭多选同时要求清空全部默认值和保留首项；三段重复描述同一编辑器                                               | 合并为一个通用属性配置章节；默认项保留最前一项，IF/THEN多元素答案清空、单元素保留；JSON无默认输入，隐藏规则专属长度/日期范围不清空历史数据。来源：src/views/rule-center/requirements.md 的2026-10-28共享编辑器、2026-11-03完整一致约定及同页最新标记段落。查看页交互改为只读浏览，编辑校验作为共享数据规则保留。                                                                                         |
| project-vla-workbench.md                                             | 单样本/五条短样本/两场景40帧并存；四相机/六相机、固定500ms/真实时间、仅内存/Mock保存、无导出/JSON导出互斥          | 将已确认两场景40帧规则整合到样本、播放、问答、保存、统计、导出正文，删除被替代的追加历史章节；保留逐任务隔离、本地文件/远端会话、控制流和生产审核未接入边界。来源：src/views/vla-annotation-workbench/requirements.md 的两场景40帧、DriveLM保存/导出段，以及docs/requirements/vla-demo-operation-guide.md；生成产物designs/vla-workbench-v2/workbench.html确认有当前标注JSON导出入口。                   |
| project-embodied-workbench.md                                        | 对象记录、页签、同标签关联、空白初始状态和布局在尾部重复多次                                                       | 对象选填关联、同标签ID约束、固定绘制帧、单记录删除、页签切换与禁用条件合并回对应交互；保留所有未实现审核持久化、素材换绑及UUID兼容边界。来源：src/views/embodied-annotation-workbench/requirements.md 的2026-11-03记录四行布局、同标签关联、空白保存及审核演示约定。合并段落继续标记v0.9。                                                                                                               |
| dataset-create.md                                                    | 最新类型命名与表格旧简称并存；创建信息失败重试后进入详情，与统一成功返回列表冲突；被替代格式/MP4规则混在正文历史表 | 类型展示统一医学影像/自动驾驶/2D图像/视频；保留内部编码。创建信息重试后返回列表，保留不重复导入。将历史表中仍有效的null提交、确认时上传、全局队列未接入等并回有效规则，移除旧单文件/直接MP4入口要求。来源：同页最新命名、统一压缩包及确认章节；src/views/dataset-management/create/useUnifiedImport.ts成功router.push(dataset-management)；docs/requirements/dataset-management/unified-import-v0.9.md。 |
| dataset-list.md、dataset-detail.md                                   | 类型表仍写原始类型；详情重复副本/图片边界；旧无限滚动、网格和独立检索卡片再次出现在历史表                          | 原始编码用于底层，界面按中文映射；当前分页、网格及内嵌设置保留一份；副本快照和入口专属图片信息并回原章节。保留本地副本无服务任务主键、设计ID识别时序、视频及原标注接口未接入。来源：同页最新标记章节及src/views/dataset-management/detail/requirements.md。                                                                                                                                              |
| label-detail.md                                                      | 全部下方内容“建设中”与新增只读标签规则区域冲突                                                                     | 基础表明确普通模版已有只读标签规则，完整树/属性/映射仍未完成，具身不展示普通标签规则。来源：同页已保存标签规则v0.9段和src/views/label-management/requirements.md。                                                                                                                                                                                                                                       |
| project-annotation.md、task-annotation.md                            | 所有样本固定6条、卡片不可点、问题映射状态与具身真实素材清单要求冲突                                                | 将普通演示与具身例外放回样本/卡片/分页规则，具身例外显式v0.9。来源：src/views/annotation-task/requirements.md具身任务素材入口及具身工作台文档。普通项目各工具的分发差异不自行扩大。                                                                                                                                                                                                                      |
| project-review.md、task-review.md                                    | 通篇禁止工作台和卡片入口与末尾具身审核入口冲突                                                                     | 说明普通任务级结论与具身样本审核演示边界，前者不被后者替代。来源：project-review.md已确认v0.9入口及src/views/embodied-annotation-workbench/requirements.md审核展示约定。                                                                                                                                                                                                                                 |
| task-annotation.md、task-review.md                                   | 顶部最新任务名称映射与表格旧医疗标题回退说明冲突                                                                   | 表格与本页已确认项目/任务ID映射规则一致，保留自定义名称和具身名称v0.9标记；未将任务状态与元信息Mock问题写为解决。来源：同页标题规则和project-annotation.md、project-review.md对应最新名称规则。                                                                                                                                                                                                          |
| scenario-list.md、scenario-overview.md                               | 列/辅助文案删除及迭代模型命名在尾部再次追加                                                                        | 合并回可用列和概览规则；保留迭代模型只计数但组件仍跳转模型仓库的显式待对齐项。来源：同页最新v0.9调整；src/views/scenario-config/requirements.md、src/views/scenario-config/detail/requirements.md。                                                                                                                                                                                                      |
| quality-plan-create.md、quality-plan-edit.md、quality-plan-detail.md | 专家复审字典/派单边界在同页重复两次                                                                                | 集中在已有v0.9专家复审章节；保留assignmentMode字段、已有节点不重置、真实服务字典与派单尚待联调。来源：同页确认内容及src/views/quality-plan/requirements.md。                                                                                                                                                                                                                                             |
| semantic-candidates.md                                               | 取消选择、单图移除、全库清空尾部重复                                                                               | 原交互章节已逐项完整说明，移除重复尾节，保留全库范围、二次确认、失败留数据、生成结果不删除。来源：同页交互1/2/5及src/views/semantic-candidates/requirements.md。                                                                                                                                                                                                                                         |
| operator-workbench.md                                                | 同时写刷新不请求接口和手动获取最新后台数据；继续按钮同时写建设中和跳转详情                                         | 后台五分钟统计明确为目标、当前为独立Mock加载反馈；待办表格与权限段统一记录入口未接入，不虚构真实导航。来源：src/views/operator-workbench/requirements.md当前原型边界与本页现状。排序口径仍列待确认。                                                                                                                                                                                                     |

## 全量检查和修改清单

以下文件路径均相对于designs/prd-review-v1/documents。除上表20份实质整理页面外，其余修改仅清除独立版本归属、重复修订过程说明或空章节；保留业务字段、文案、限制及现有有意义的v0.9标记。

- `dataset-create.md`：合并有效规则。
- `dataset-detail.md`：合并有效规则。
- `dataset-list.md`：合并有效规则。
- `executive-dashboard.md`：清理归属或维护过程说明。
- `group-create.md`：清理归属或维护过程说明。
- `group-edit.md`：清理归属或维护过程说明。
- `group-list.md`：清理归属或维护过程说明。
- `label-create.md`：清理归属或维护过程说明。
- `label-detail.md`：合并有效规则。
- `label-edit.md`：清理归属或维护过程说明。
- `label-list.md`：清理归属或维护过程说明。
- `login.md`：清理归属或维护过程说明。
- `member-create.md`：清理归属或维护过程说明。
- `member-edit.md`：清理归属或维护过程说明。
- `member-list.md`：清理归属或维护过程说明。
- `merchant-create.md`：清理归属或维护过程说明。
- `merchant-detail.md`：清理归属或维护过程说明。
- `merchant-edit.md`：清理归属或维护过程说明。
- `merchant-list.md`：清理归属或维护过程说明。
- `model-create.md`：清理归属或维护过程说明。
- `model-detail.md`：清理归属或维护过程说明。
- `model-edit.md`：清理归属或维护过程说明。
- `model-list.md`：清理归属或维护过程说明。
- `operator-workbench.md`：合并有效规则。
- `project-annotation.md`：合并有效规则。
- `project-create.md`：清理归属或维护过程说明。
- `project-edit.md`：清理归属或维护过程说明。
- `project-embodied-workbench.md`：合并有效规则。
- `project-list.md`：清理归属或维护过程说明。
- `project-records.md`：清理归属或维护过程说明。
- `project-review-records.md`：清理归属或维护过程说明。
- `project-review.md`：合并有效规则。
- `project-tasks.md`：清理归属或维护过程说明。
- `project-visualization.md`：清理归属或维护过程说明。
- `project-vla-workbench.md`：合并有效规则。
- `quality-plan-create.md`：合并有效规则。
- `quality-plan-detail.md`：合并有效规则。
- `quality-plan-edit.md`：合并有效规则。
- `quality-plan-list.md`：清理归属或维护过程说明。
- `role-create.md`：清理归属或维护过程说明。
- `role-edit.md`：清理归属或维护过程说明。
- `role-list.md`：清理归属或维护过程说明。
- `rule-create.md`：合并有效规则。
- `rule-detail.md`：合并有效规则。
- `rule-edit.md`：合并有效规则。
- `rule-list.md`：清理归属或维护过程说明。
- `scenario-assets.md`：清理归属或维护过程说明。
- `scenario-create.md`：清理归属或维护过程说明。
- `scenario-evaluations.md`：清理归属或维护过程说明。
- `scenario-list.md`：合并有效规则。
- `scenario-models.md`：清理归属或维护过程说明。
- `scenario-overview.md`：合并有效规则。
- `scenario-projects.md`：清理归属或维护过程说明。
- `scenario-tasks.md`：清理归属或维护过程说明。
- `scenario-workflow-builder.md`：清理归属或维护过程说明。
- `scenario-workflows.md`：清理归属或维护过程说明。
- `scene-search.md`：清理归属或维护过程说明。
- `search-settings.md`：清理归属或维护过程说明。
- `semantic-candidates-create.md`：清理归属或维护过程说明。
- `semantic-candidates.md`：合并有效规则。
- `task-annotation.md`：合并有效规则。
- `task-list.md`：清理归属或维护过程说明。
- `task-project.md`：清理归属或维护过程说明。
- `task-review-records.md`：清理归属或维护过程说明。
- `task-review.md`：合并有效规则。

检查后未改动：`project-image-workbench.md`、`project-overview.md`、`project-point-cloud-workbench.md`。

## 保留的待确认事项与未实现边界

- project-overview.md：平均标注、返修、审核、复检时长的表头公式写成“样本数/累计时长”，与同页效率章节“累计时长/样本数”及分钟单位互相冲突。缺少确认依据，本次将绩效四项冲突公式替换为明确的统计口径待确认说明；原公式保留在 Git 历史及本报告：原表头为样本数/累计时长，效率章节为累计时长/样本数。不自行确定最终计算公式；生产指标数据服务也不能由示例反推。
- operator-workbench.md：需求源同时记待办按截止日期正序/倒序、创建时间倒序；旁栏当前写正序。保留现状与目标区别，排序最终契约需单独确认，未借本次整理修改业务。
- VLA需求源自身仍有EP-001只读、单样本内存和旧五样本历史段；本次仅允许整理旁栏Markdown，没有同步改src/views需求。后续需按同一两场景契约整理来源文档。异步保存成功提示最终原文待核对；不虚构新提示。生产标注保存/真实审核/控制训练协议均未接入。
- 场景总览“迭代模型”已确认只计数，当前组件仍绑定模型仓库跳转，差异保留；不以文档改写表示运行时已修复。
- 多商户：全局唯一账号、同商户号码唯一、跨商户号码复用及授权会话切换均待正式后端；首次默认商户、切换时草稿/缓存处理、手机号变更后的身份关联更新契约及专用错误原文仍待确认。保留原字段和明确的待接入状态。
- 商户默认密码admin123456与现重置123456、授权日期+15天与现当天仍是明确差异；分组50人上限、角色保存/删除、成员更新和重置等接口缺口未被去重掩盖。
- 数据集：生产导入不携带所有新增策略；目录引用/自动建桶/原标注转换/视频抽帧仍待接口；5GB前端限制不代表真实服务已支持；设计ID首次直达隔离时序待实现；本地副本没有真实向量任务主键。
- 标签/规则：模版名称及属性完整业务校验、引用编辑保护、模型设计器保存/回填、规则执行器仍未接入。专家复审后端枚举和派单语义仍待联调。

## 验证与交接

仅文档语义整理，不宣称业务或浏览器验收。检查Markdown格式、diff空白、全量文件/标题完整性及关键冲突句清除；不运行或更改renderer和manifest。68份PRD及本报告通过Prettier检查；git diff --check通过。静态核查确认68份均保留功能说明、交互逻辑、规则与限制，65份发生改动；整页v0.9入口仍保留，规则枚举冲突句及VLA被替代历史章已清除。原有运行时代码由其他代理负责，本次不做业务测试、全仓ESLint、类型检查或构建，避免将无关运行时结果归因于文档整理。

## 最终迁移

全部68页已迁移至隐藏迭代元数据，正文不再显示版本标识。最初迁移覆盖2462个需求单位；v0.8为未标记基线，显式新增/调整及整页归属转换为v0.9。去除版本维护残句；四项绩效平均时长公式改为待确认说明，避免正文同时给出互相矛盾的计算依据。
