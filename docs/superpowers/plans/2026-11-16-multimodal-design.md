> 2026-11-17清理结论：用户已明确放弃本独立原型，相关实现代码、路由及专属mock和资源已删除。本文仅保留历史需求／计划／验证记录，不代表当前可用能力。

> 已被修订方案取代：以下计划及完成勾选仅对应上一版独立原型，不代表新流程已实现。现行页面清单为 docs/superpowers/specs/2026-11-16-multimodal-existing-flow-design.md；用户确认后另写执行计划。

# 多模态标注设计预研 Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development for the independent UI tasks, followed by integration and browser verification.

**Goal:** 在隔离的本地 codex/multimodal-annotation-design 分支提供可完整体验的配置、生成、返修、多级审核、结果继承和导出设计原型。

**Architecture:** 新增项目类型进入独立业务路由，复用主布局、Ant Design Vue、主题变量与表单壳。新增局部 API mock 通过 mock-storage 异步保存 JSON，纯业务转换实现审核准入、版本与继承边界；所有模拟操作明确标识，不改真实登录和既有项目接口。

**Tech Stack:** Vue 3 / TypeScript / Ant Design Vue / Vite / Vitest，使用已有依赖。

**Spec:** docs/requirements/project-management/multimodal-annotation.md

## Global Constraints

- 42项确认保持完整，模型与视频处理均为局部设计模拟，不宣称真实推理或导入成功。
- 不合并、不推送；原工作目录及未提交改动不参与此分支。
- 新业务保存只通过 src/api/mock-storage.ts；所有页面文案集中语言包。
- 无新增依赖；每个新方法写用途注释，条件分支说明业务边界，注释比例大于10%。
- 现有表格、弹窗、布局及表单规范继续适用；先更新需求，再改组件。

### Task 1: 数据契约及状态转换（本地执行）

Files: src/api/multimodal-design/{types,domain,index}.ts, domain.test.ts, mock/data/multimodal-annotation-design-v1.json, src/api/mock-storage-keys.ts。

- [x] 定义项目配置、帧与空间对象、任务批次、审核版本、来源及历史。
- [x] 先测试并验证失败：配置变更使试跑失效，批内失败阻断审核，逐级通过后整批发布，驳回回到首级，重试保留成功项，停止继续不覆盖成功结果，来源仅选通过且精确对齐版本。
- [x] 实现纯函数及异步存取，使用 compare-and-swap 阻止并发覆盖；写入失败保留页面草稿。
- [x] 覆盖三种输入方式与四种图形的可视样例，模型能力及双向映射提供真实可操作的设计模拟。

### Task 2: 项目配置页面（独立工作者）

Files: src/views/multimodal-design/components/ConfigurationPanel.vue, OutputSchemaEditor.vue, SourceMappingPanel.vue, src/locales/messages/multimodal-design/config.ts。

- [x] 以任务1共享类型为契约，输入方式、素材来源、模型能力、提示词、结构化字段、类别属性、骨骼点位连线均可编辑。
- [x] 来源继承与参考分别选择固定版本；显式映射和精确对齐反馈。
- [x] 试跑和负责人确认、配置版本失效、视频默认参数、角色及多级审核配置可体验。
- [x] 仅通过 props 读取，emit 保存、试跑、确认；不在组件直接持久化或调用网络。

### Task 3: 工作台及结果集（独立工作者）

Files: src/views/multimodal-design/components/ReviewWorkbench.vue, AnnotationCanvas.vue, ResultSetsPanel.vue, src/locales/messages/multimodal-design/workbench.ts。

- [x] 原图与语义、四类空间结果组合显示，框/多边形/点/骨骼可选择和修改，抽样帧时间可切换。
- [x] 当前帧/范围/片段修订先预览后保存，显示继承保护、模型原始内容及操作历史。
- [x] 审核员可修订本级；整批通过/驳回入口和层级明确。
- [x] 正式结果集按结构/项目/版本选择；只展示发布版本，支持追溯及原生/COCO/YOLO导出。

### Task 4: 任务页、原入口整合（本地执行）

Files: src/views/multimodal-design/index.vue, components/TasksPanel.vue, useMultimodalDesign.ts, src/router/index.ts, src/views/project-management/project-type-options.ts, components/ProjectBasicInfoStep.vue, src/locales/messages/{zh-CN.ts,multimodal-design/index.ts}。

- [x] 使用现有 project-management 权限的子路由，新增大模型图像标注卡片，原表单选择进入新设计页面；项目列表提供可发现的设计预研入口。
- [x] 四个页面标签：配置试跑、生成任务、审核工作台、正式结果集。
- [x] 任务创建、运行/停止/继续/手动重试、失败注入演示、整批校验准入及驳回返修可操作。
- [x] 所有 mutation 经业务 API；loading、空态、失败及竞争错误可见。

### Task 5: 验证、文档与交付（本地执行及独立评审）

- [x] 对改动文件执行 Prettier、ESLint，执行相关业务测试与 vue-tsc、构建。
- [x] 重启隔离 dev server，验证现有登录、类型卡入口及配置→试跑→任务→失败重试→审核→发布→结果导出。
- [x] 桌面与窄屏、深浅主题截图，检查控制台及新增路由；记录遗留基线问题。
- [x] 独立审查需求与实现，修复阻断问题。
- [x] 保留本地分支及验收记录，不合并、不推送。

## 验证限制

本期不进行合并、推送、真实模型调用或生产部署。浏览器下载权限未获授权，实际文件下载未验；深色仅检查令牌与源码，未进行浏览器全流程。全量类型及1项项目列表旧测试存在基线问题，详见验收记录。
