# pc-tool 测试说明

## 当前脚本

- `npm run test:unit`：执行 Vitest 单元测试和组件测试，是当前可稳定运行的主回归入口。
- `npm run test`：同 `test:unit`，用于本地快速回归和后续 CI 接入。
- `npm run test:unit:watch`：单元测试监听模式。
- `npm run test:e2e`：Playwright E2E 入口，当前已完成配置骨架，真实联调阶段优先基于后端测试数据补齐场景用例。
- `npm run typecheck`：保留类型检查入口。当前项目存在较多历史类型错误，暂不放入 `npm test` 主链路，避免阻塞本次迭代测试落地。

## 已覆盖范围

- `normalizeTaskLabels`：验证后端 `labels` 字段能转换为标注工具 `classType` 结构，并保留属性选项原始 `value`。
- `Editor.saveObject`：验证正式保存成功、失败和无变更不保存三类路径。
- `CopyFrameMenu`：验证复制相邻帧前先保存源帧，保存失败时阻止复制。
- Header 基础组件：验证状态胶囊、图标按钮和帧导航器的渲染、禁用态与事件。

## 暂不覆盖

- 草稿功能保持现状，等待产品确认隐藏模块或调整为正式保存提醒后再补自动化用例。
- Playwright E2E 暂不写强依赖后端数据的用例，真实联调阶段去掉运行时 mock 后，需要等后端提供稳定测试任务、帧、模型、标签和保存数据再落地。
- `typecheck` 当前失败属于历史类型债，本次只记录风险，不在测试主链路中强制执行。
