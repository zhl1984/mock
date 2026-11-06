# 具身智能全局标签面板

## 目标与场景

具身智能工作台通过 `/scenario-iframe/embodied/:taskId/:itemId?layoutId=global-label-panel` 展示样本级全局标签配置。

## 字段与交互

- 普适性表单视觉规则统一维护在 `src/styles/ant-design/form.less`；面板只保留标签分组、标题、分隔线和整体滚动布局，不重复定义字段及控件的通用样式。

- `GlobalLabelPanel.vue` 按全局标签返回顺序展示标题与属性表单，标签以 labelId 标识。
- 复用 PropertyForm 和现有 schema 转换，默认值、必填、只读、类型与选项由配置决定。
- 所有分组展开，分隔线区分，整体纵向滚动，适配深浅主题、窄屏与长标题。
- 每组独立维护临时编辑值，不读取已有标注，不直接调用保存或提交接口。
- 注册 `annotation-draft` 与 `annotation-submit`，均沿用公共标签面板协议返回 `{ data: { frames: [], globalLabelAttributes } }`，每项包含 labelId、name、labelAttributes；包含未编辑默认值，不新增提交专属校验。
- 配置未就绪或加载失败时返回 valid: false；空配置加载成功可收集空数组。每次返回独立快照，卸载时注销两个收集器。

## 状态与接口

- 使用 scenarioIframeApi.getLabelConfig(taskId, "GLOBAL")；过滤集中于 API，本次仅本地过滤，不向后端新增查询协议。
- 加载时展示 Spin，空集合展示统一空状态，失败沿用全局请求错误处理和一次业务错误提示。
- 任务变化重置配置与编辑值，忽略过期响应；卸载后不再写入状态。
- 不增加 mock，不影响已有真实接口及其他场景。

## 验收

入口可以加载面板；仅显示配置中的全局标签；相同属性 ID 在不同标签之间独立编辑；旧调用不传 labelType 保留完整响应。无保存、提交及标注查询请求。
