# 大模型图像标注现有流程 Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development for the disjoint form, 2D and dataset UI tasks; the controller implements domain rules and task integration, reviews all changes, then verifies the complete flow.

**Goal:** 在原项目创建、标注任务、质检任务、2D设计器和数据集样本内完成已确认的11项设计流程。

**Architecture:** 新增局部llm-image-project API保存模型配置、实际样本和关联任务。复用原表单与2D组件，以明确上下文切换数据和本类项目审核编辑权限；新API通过mock-storage存取，不替换登录与原接口。

**Tech Stack:** Vue3, TypeScript, Ant Design Vue, Vite, Vitest；无新依赖。

**Spec:** docs/superpowers/specs/2026-11-16-multimodal-existing-flow-design.md

## Global Constraints
- 仅隔离分支开发，不合并、不推送、不覆盖已有mock快照。
- 试标默认10张图片/抽样帧；一级全量通过放行普通任务，最终级通过才正式发布。
- 任意JSON路径映射与模板对应分开；保留原始结果与修改记录。
- 视频逐抽样帧、无片段追踪；新类型质检可编辑，传统2D审核保持只读。
- i18n、现有令牌、注释、mock-storage及页面需求规范继续适用。

## Task 1：业务规则与mock API（controller）
- [ ] 在src/api/llm-image-project/domain.test.ts写失败测试，覆盖取样去重、映射与坐标、全量放行、高级驳回、失败重试及正式版本。
- [ ] 实现types.ts、mapping.ts、domain.ts、index.ts，公开getLlmProject、getLlmWorkbenchContext、saveLlmSampleResult、reviewLlmSample、decideLlmTask、runLlmPendingTasks、getLlmPublishedResults。
- [ ] 登记独立mock键，保存后才返回成功；测试通过。

## Task 2：创建表单（form worker）
- [ ] 修改ProjectConfigurationForm、BasicInfo、DataSource、LabelTemplate和新增LlmImageSettings。
- [ ] 大模型图像卡片不跳转；模板可选；添加提示词、试标、模型和路径映射预览。
- [ ] 配置存入ProjectDetailDisplay.llmImage，不改原类型必填规则；补关键行为测试和文档。

## Task 3：现有2D（2D worker）
- [ ] 复用image-annotation-workbench，按query上下文加载新API结果和真实mock样本。
- [ ] 对象百分比和像素往返；新增右侧语义/JSON面板，原始输出及历史可追溯。
- [ ] 仅本类质检可编辑，当前样本审核与整任务通过分开；传统行为回归。

## Task 4：数据集结果（dataset worker）
- [ ] 在现有样本详情右侧新增按来源分组、项目/正式版本选择和结果内容。
- [ ] 选择同步叠框，默认只展示当前正式结果，不影响检索临时标注。
- [ ] 移除数据集旧预研跳转，验证空态和切换。

## Task 5：原任务适配与验证（controller）
- [ ] project-task-mock及annotation-task/detail按实际LLM任务成员生成记录，进入原2D。
- [ ] 原项目列表/详情移除旧预研投影与按钮，显示正常项目与试标进度。
- [ ] scoped Prettier/ESLint/类型/业务测试，生产构建，重启隔离预览。
- [ ] 浏览器走通创建→试标→一级全审→普通任务→最终发布→数据集，以及高级驳回暂停；记录任何基线与验证限制。

## 接口与协作
共享接口以src/api/llm-image-project/types.ts为准。controller提供API；worker只修改其分配的UI范围，语言包各自独立文件。不创建新任务线程，不自行提交他人改动。

## 决策记录
- 已有隔离克隆及分支可写，继续复用；不重建worktree。
- 实施中按正常项目数据集真实样本接入，内置样例提供可体验的道路素材；所有模型结果明确为设计mock。

