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
| 对象列表、全局标签和审核卡片 | `panel-content.less` |
| 属性字段、输入、下拉及审核表单 | `panel-properties.less` |
| 异常校验卡片和空态 | `components/AnnotationPanelValidation.vue`、`panel-validation.less` |
| 浅色主题变量 | `panel-theme.less` |

点云保留轨迹、编辑器事件、筛选条件、审核数据及旧版组件接口适配；不得重新添加独立的标题、搜索、关闭、固定区或列表皮肤。界面规则调整应修改共用源，并检查三个调用端。

## 2026-11-20 验证

- 浏览器在1680×1000、同主题及同面板宽度下对比四类面板的三种形态。2D与医疗、2D与点云共24组对比通过：标题、操作区、状态按钮、关闭按钮、搜索及筛选按钮的相对坐标、尺寸、文字和颜色一致。
- 2D及医疗浅色标题正常；点云实际对象属性字段坐标与医疗一致。搜索、筛选、医疗对象/样本批注、必填拦截、异常定位修复、点云悬窗重开及关闭保留选择通过。浏览器写入均在测试上下文拦截，未修改用户样本。
- 面板相关4组44项测试、ESLint、主应用构建和点云构建通过，已同步点云静态入口及资源。
- 全量类型检查仍被模型配置组件既有语法错误和Vite配置导入扩展名错误阻断，不能据构建通过认定全量类型检查通过。
