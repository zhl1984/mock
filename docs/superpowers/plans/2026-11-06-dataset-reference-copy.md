# 数据集标识与引用复制实施计划

**Goal:** 新建确认生成14位业务ID，列表展示创建信息并支持已就绪数据集的样本URL引用复制。
**Architecture:** 保留三类数据源和既有接口主键；独立目录API经现有mock-storage保存身份及副本样本引用快照，Store合并展示，详情复用样本API分页。
**Tech Stack:** Vue 3、TypeScript、Pinia、Ant Design Vue、Vitest。
**Spec:** src/views/dataset-management/requirements.md

- [x] 编写目录API行为测试，验证时间ID、就绪校验、跨页URL原样引用、ID冲突及失败不落盘；运行Vitest确认失败。
- [x] 实现src/api/dataset-catalog.ts并登记业务键和空JSON；扩展Dataset可选业务字段，样本API优先读取副本快照。
- [x] 新建流程在提交时捕获账号和时间，保存生成身份；实际导入已成功而身份保存失败时保留完成结果，支持只重试元信息保存。
- [x] Store加载和刷新合并目录；列表新增三列和复制入口，复用既有格式化与操作样式。
- [x] 运行API、新建、列表、详情及Store回归和格式/ESLint/类型检查，按实际输出报告。

- [x] 按补充要求保留文字操作按钮，复制场景及向量状态，在列表和详情回显；副本场景独立保存。
