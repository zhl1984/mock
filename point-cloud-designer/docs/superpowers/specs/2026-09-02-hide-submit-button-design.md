# 隐藏顶部提交按钮设计

## 目标

本版本暂不提供顶部“提交”操作入口，但保留“检验”按钮和现有底层提交方法，便于后续恢复功能。

## 方案

- 修改 `src/components/Header/index.vue`，移除标题和标签为“提交”的 `HeaderActionIcon`。
- 保留“检验”按钮及其 `onValidate` 调用，不改变校验结果提示行为。
- 保留 `useHeader` 中的 `onCommitSample` 和相关提交逻辑，不做数据流或 API 变更。

## 验证

- 增加 Node 回归测试，确认 Header 模板不再渲染 `btn-commit` 入口，同时仍保留 `btn-submit` 检验入口。
- 运行新增 Node 测试、已有相关 Node 测试、生产构建和 `git diff --check`。
