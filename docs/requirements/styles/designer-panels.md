# 设计器右侧面板共用实现

适用：2D、医疗及3D点云设计器的标注对象、对象属性、审核批注、异常校验面板。

## 根因与维护边界

此前点云仍单独维护标题、搜索、筛选、列表及停靠容器模板，并通过局部样式覆盖。原生按钮默认内边距、两版Ant Design Vue的默认样式和父级主题继承不同，导致文本基线和操作按钮相对位置漂移。浅色功能面板未统一提供标题使用的主题变量，导致2D白色面板出现深色标题栏。

统一后的源文件在 `src/views/image-annotation-workbench/`，点云直接导入，医疗沿用2D面板：

| 职责 | 唯一共用源 |
| --- | --- |
| 停靠容器、固定分隔、功能入口栏 | `components/AnnotationPanelDock.vue`、`components/AnnotationPanelDivider.vue`、`panel-dock.less` |
| 标题、操作区、关闭按钮 | `components/AnnotationPanelHeader.vue` |
| 三态按钮和面板交互 | `components/AnnotationPanelModeControl.vue`、`components/AnnotationFunctionPanel.vue`及现有布局composable |
| 搜索输入、筛选触发按钮 | `components/AnnotationPanelSearch.vue`、`components/AnnotationPanelFilterButton.vue` |
| 对象列表、全局标签和审核卡片 | `panel-content.less`、`components/AnnotationObjectToolIcon.vue` |
| 属性字段、输入、下拉及审核表单 | `panel-properties.less` |
| 异常校验卡片和空态 | `components/AnnotationPanelValidation.vue`、`panel-validation.less` |
| 浅色主题变量 | `panel-theme.less` |

点云保留轨迹、编辑器事件、筛选条件、审核数据及旧版组件接口适配；不得重新添加独立的标题、搜索、关闭、固定区或列表皮肤。界面规则调整应修改共用源，并检查三个调用端。

## 2026-11-23 对象行文字

- 对象属性面板的单选选中态统一为16px主题色圆圈和居中的8px白点，未选中时隐藏白点，深浅主题复用同一套规则。

- 工具栏共用普通 CSS 选择器，适配主应用与点云入口。对象属性的深色输入、下拉和选项状态由面板样式统一提供。全局标签和普通对象使用同一字段布局和字号。

- 共用对象属性控件内容统一使用次级文字颜色：输入框（含文本、数字和多行）与下拉框、单选及复选项一致，深浅主题分别沿用--iaw-text-secondary，不再以主文字色强调输入内容；控件状态、边框、必填校验和占位符规则保留。同步清理2D及医疗工作台的主色覆盖，不更新网页PRD或业务数据。

- 三端对象行与全局标签共用18px图标，图形按绘制类型和标签配色展示。对象名称、全局标签名与编辑、删除图标使用font-sm（13px），人工/AI来源使用font-xs（12px）；标签组仍14px。空列表布局统一，现有操作与数据接口保持一致。

- 异常校验共用卡片的hover背景与审核批注一致，为rgb(127 150 175 / 8%)，离开恢复主题背景；三端沿用同一规则，卡片边框、文字及点击选择行为不变。

## 2026-11-20 验证

- 浏览器在1680×1000、同主题及同面板宽度下对比四类面板的三种形态。2D与医疗、2D与点云共24组对比通过：标题、操作区、状态按钮、关闭按钮、搜索及筛选按钮的相对坐标、尺寸、文字和颜色一致。
- 2D及医疗浅色标题正常；点云实际对象属性字段坐标与医疗一致。搜索、筛选、医疗对象/样本批注、必填拦截、异常定位修复、点云悬窗重开及关闭保留选择通过。浏览器写入均在测试上下文拦截，未修改用户样本。
- 面板相关4组44项测试、ESLint、主应用构建和点云构建通过，已同步点云静态入口及资源。
- 全量类型检查仍被模型配置组件既有语法错误和Vite配置导入扩展名错误阻断，不能据构建通过认定全量类型检查通过。
