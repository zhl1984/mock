# 提示词模版列表 Implementation Plan

**Goal:** 新增列表路由、局部 mock 和可共享的完整模版集合。
**Architecture:** API 返回原始模型，Pinia 保存 shallowRef 集合，页面预生成展示字段并处理搜索及多类型筛选，公共表格承担分页与字段管理。
**Tech Stack:** Vue 3、TypeScript、Pinia、Ant Design Vue；不新增依赖。

- [ ] 在 src/stores/prompt-template.test.ts 覆盖并发初始化、复用缓存、刷新整体替换及失败后重试，先运行确认失败。
- [ ] 创建 src/api/prompt-template.ts 和 src/stores/prompt-template.ts，提供 getPromptTemplateListApi(): Promise<PromptTemplateRecord[]>、initialize(): Promise<void>、refresh(): Promise<void>。
- [ ] 新增 src/locales/messages/prompt-template.ts，并在 zh-CN.ts 注册。实现 src/views/prompt-template/index.vue，复用 DmAppTable；预生成 createdAtDisplay，原始字段不变。
- [ ] 在 src/router/index.ts 配置主布局路由，在 src/stores/user.ts 保留原菜单并加入设计入口。
- [ ] 执行定向测试、Prettier、ESLint 和 yarn type-check；审阅差异并报告验证范围。

## 二级页与操作扩展（用户已确认）

- [x] 先编写并运行 API 行为测试，确认缺少详情、新建、编辑、复制、删除接口时失败。
- [x] 在 API 层维护运行期详情和独立副本，复制返回新 ID，CRUD 后刷新共享 store。
- [x] 新建 /create、编辑 /:id/edit、查看 /:id/view 共用详情表单；父列表保留实例及筛选状态。
- [x] 名称、类型、正文必填，描述选填；查看态禁用表单，仅提供取消。
- [x] 删除使用统一危险确认框，复制直接创建副本并跳转编辑，操作防重复。
- [x] 定向 API/store 六项测试通过；ESLint 通过。应用类型检查单独记录结果，不修复无关历史问题。
