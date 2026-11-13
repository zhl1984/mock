# 具身智能标注对象面板实现计划

需求依据：`src/views/scenario-iframe/layouts/embodied/annotation-objects/requirements.md`。方案已在会话确认，直接完成实现和验证。

1. 定义对象/标注父子模型、完整快照读取及独立历史与本地编辑缓存；测试同步与初始化顺序、时间过滤和属性保留。
2. 实现名称校验、track 候选/归并/拆分、标签重置及 FRAME 收集；测试人工/模型差异和跨帧关联规则。
3. 新增 AnnotationObjectsPanel 编排和 ObjectCard 表单，复用 PropertyForm、原生 Message 和主题；注册 label 布局、四种模式及收集器，测试关键组件行为。
4. 在 Demo 已支持面板、开发流程及验证教程对应章节同步协议和完整示例；构建 Demo SDK。
5. 运行有意义的业务与组件测试、Prettier、ESLint、类型检查，报告既存错误及未完成的视觉验收。
