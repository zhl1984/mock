# 具身智能全局标签面板实施计划

**目标：** 配置驱动的全局标签分组表单，不在面板维护提交。

**架构：** 复用现有 API、动态 schema 转换和 PropertyForm。新增 embodied 场景布局，不调整现有调用方。

**约束：** 不增加依赖；不提交 Git；仅修改必要文件；文案复用语言包；沿用 Composition API 与 scoped 样式。

1. 在 API 原有测试中覆盖可选 `labelType` 的 GLOBAL、NORMAL 过滤及缺省兼容，运行测试确认失败，再扩展 `getScenarioIframeLabelConfigApi(taskId, labelType?)`。保持响应结构、元数据和原始响应不变，仅清空未选类型集合。
2. 在 `layouts/embodied/requirements.md` 记录页面契约；新增 `GlobalLabelPanel.vue` 与 `index.ts`，注册 `embodied/global-label-panel`。复用 `toDynamicFormSchema` 与 `PropertyForm`，本地隔离各标签编辑值，监听任务切换并清理过期请求。
3. 更新场景主需求文档及类型列表。验证配置加载、空状态、只读/默认值、分组编辑隔离和任务切换。
4. 运行相关 Vitest、改动文件 Prettier/ESLint 与全项目类型检查，检查最终差异；保留未提交改动并如实报告未完成的视觉验收。
