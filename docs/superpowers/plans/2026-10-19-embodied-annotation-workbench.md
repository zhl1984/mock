# 具身智能标注工作台实现计划

**目标：** 从具身智能标注任务新标签页打开无管理导航的工作台，提供参考页面的编辑体验及持久化 mock。

**架构：** Vue 页面按播放器、时间轴、属性面板和页面编排划分职责；API 模块维护类型、种子、校验与存储；路由沿用现有全屏鉴权方式。

**技术栈：** Vue 3、TypeScript、Ant Design Vue、Vue Router、Vitest，使用现有依赖。

**设计依据：** [已确认方案](../specs/2026-10-19-embodied-annotation-workbench-design.md)。

## 约束

- 保留当前工作区已有改动，在当前设计分支实现；不提交、不推送。
- 不新增依赖；真实登录与无关接口保持原调用。
- 需求先于代码，mock 位于 API 层，localStorage 按项目、任务、样本隔离。
- 文案国际化，使用现有主题变量与字体、间距工具类。
- 新路由后重启 dev server，浏览器实际验收。

## 1. 入口与持久化边界

- [x] 同步标注任务需求和新增工作台需求。
- [x] 先增加测试：具身任务新标签页参数；不同样本隔离；损坏快照和写入失败；空动作与模拟提交锁定。
- [x] 运行 `corepack yarn test src/api/embodied-annotation-workbench/index.test.ts src/views/annotation-task/detail/index.test.ts`，确认缺少实现导致失败。
- [x] 实现 `src/api/embodied-annotation-workbench/{types,seed,index,validation}.ts`；为具身任务详情提供独立 toolCode 绑定，保持接口 designerCode 不变；注册 `/uitool/embodied-annotation` 全屏鉴权路由。
- [x] 同一测试命令通过后继续。

## 2. 页面与编辑行为

- [x] 创建 `src/views/embodied-annotation-workbench/index.vue`、页面 composable、播放器、时间轴和标注面板；复制 18 张参考帧到 public/media。
- [x] 先测试草稿修改、撤销重做、边界限制、保存恢复、提交阻断及样本切换保护，再实现对应逻辑。
- [x] 实现参考三栏布局、四个媒体模式、四个标注标签页、规范弹窗、质检抽屉和折叠面板。
- [x] 测试以关键用户行为和模型变化为准，不为 CSS 或模板字符串写测试。

## 3. 验收

- [x] 针对涉及文件运行 Prettier、ESLint、相关测试及项目构建；独立运行应用级类型检查，区分既有错误。
- [x] 重启本地服务，从具身标注任务按钮进入；验证新标签页、全屏内容、样本定位、四个标签页与媒体切换。
- [x] 编辑保存、刷新恢复，检查控制台及桌面布局、较窄视口溢出；保存实际页面截图。
- [x] 对照设计验收标准自审改动，交付结果与限制。

## 验证结果

- 7 个相关测试文件、45 项测试通过；涉及代码的 ESLint 通过。
- 生产构建通过；应用级类型检查仍被既有模型配置弹窗的语法错误阻断（ConnectModelModal.vue:428–429、EditModelModal.vue:466–467）。
- 浏览器验证了新标签页与查询参数、独立全屏、四个标注页签、四个媒体模式、播放、样本前后切换、暂存后刷新恢复、阻断提交及 390px 窄屏无横向溢出。
- 播放素材为 18 张参考演示帧，多模态和提交为本地 mock。
- 自动代码审查两次未收到任务载荷，未产生审查意见；已人工检查入口、持久化、撤销重做和提交锁定边界。
