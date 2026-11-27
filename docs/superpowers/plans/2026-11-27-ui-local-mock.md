# UI 全量本地 Mock 实施计划

> For agentic workers: 使用 subagent-driven-development 分模块实施，最后统一检查网络入口与构建。

Goal: UI 分支所有业务 API 直接调用 src/mock，开发与部署均无真实接口依赖。
Architecture: 保留 API 公开契约；业务模拟和样例放 src/mock；共享存储只维护当前页面会话。
Tech Stack: Vue 3、TypeScript、Vite、Yarn、Vitest，无新依赖。

## 全局约束

遵守已批准的 docs/superpowers/specs/2026-11-27-ui-local-mock-design.md。直接在用户明确指定的 UI 分支改造；保留现有页面和 API 契约。业务数据禁止浏览器持久化。列表初始数据超过默认一页。每组先读需求并更新，先写行为测试验证失败，再实施、验证。

## Task 1: 共享存储与样例

- [x] 将 mock/data 样例迁入 src/mock/fixtures，更新导入和脚本引用。
- [x] 为 DEV 与构建模式都不联网、不访问浏览器存储的行为编写测试。
- [x] 将 mock-storage 兼容入口委托 src/mock/shared/storage，保留校验、复制隔离、有效空集合、CAS。
- [x] 移除 Vite mock 文件插件与真实业务代理，保留 PRD 开发工具。

验证：yarn test src/api/mock-storage.test.ts src/api/mock-storage.production.test.ts。

## Task 2: 认证和组织权限

- [x] 本地实现 auth、merchant、member-management API，数据放 src/mock/auth 与 src/mock/organization。
- [x] 保留登录、退出、认证恢复、角色菜单；默认演示管理员可访问完整设计菜单。
- [x] 行为测试覆盖错误凭据、CRUD、分页、角色分组与成员关联，执行对应测试与 lint。

## Task 3: 配置

- [x] 本地实现 label、rule、scenario、development-config、model-config、quality-plan 和 prompt-preview；模拟数据放 src/mock/configuration。
- [x] 使用现有样例，补齐关联及多页枚举覆盖，测试分页筛选和增删改。
- [x] 更新需求并运行相关测试。

## Task 4: 项目任务与数据集

- [x] 本地实现 project、annotation-task、quality-task、quality-comment、dataset、dataset-storage。
- [x] 保留原有设计项目任务样例和标注结果，上传不连接对象存储，下载使用本地资源。
- [x] 覆盖详情、分页、状态提交、导入流程及跨模块关联测试。

## Task 5: 检索、推理与其他传输

- [x] 启用已有语义检索本地路径，删除独立 Axios 客户端，模拟连接测试、检索、重排和推理结果。
- [x] 排查上传库、独立工作台、iframe、fetch/XHR/WS/EventSource、外部资源，消除业务联网。
- [x] 为直接模拟服务及禁止真实请求规则增加测试，保留本地静态媒体读取能力。

## Task 6: 规范与最终验收

- [x] 更新 AGENTS、README、local-mock-persistence 和相关模块需求；移除冲突旧规范。
- [x] 执行 Prettier、ESLint、类型检查、相关测试与完整构建。
- [ ] 浏览器验证开发和构建预览路由及关键操作，无业务网络请求；不可验证项如实记录。
- [x] 审查全部改动，报告剩余风险，不将未验证内容声明为通过。
