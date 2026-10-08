# 隐藏顶部提交按钮实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 从顶部 Header 移除“提交”按钮，同时保留“检验”按钮和底层提交逻辑。

**Architecture:** 仅调整 `Header` 模板的渲染入口，不修改 `useHeader` 的提交方法、API 或状态流。使用 Node 原生测试读取模板中的操作入口，防止 `btn-commit` 重新渲染，并确认 `btn-submit` 仍存在。

**Tech Stack:** Vue 3、TypeScript、Vite、Node `node:test`。

## Global Constraints

- 只移除顶部“提交”按钮。
- 顶部“检验”按钮必须保留。
- 底层提交方法和相关 API 暂时保留，便于后续恢复。
- 不改变质检模式、保存状态、校验提示和其他 Header 操作。

---

### Task 1: 移除 Header 提交入口

**Files:**
- Modify: `src/components/Header/index.vue`，删除标题和标签使用 `btn-commit`、点击调用 `onCommitSample` 的 `HeaderActionIcon`。
- Test: `tests/node/headerSubmitVisibility.test.mjs`，新增 Header 操作入口回归检查。

**Interfaces:**
- Consumes: 现有 `Header` 模板、`btn-commit` 提交入口和 `btn-submit` 检验入口。
- Produces: Header 不再渲染提交入口，但继续渲染并调用检验入口。

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const headerSource = await readFile(
    new URL('../../src/components/Header/index.vue', import.meta.url),
    'utf8',
);

test('removes the header submit action while keeping validation', () => {
    assert.doesNotMatch(headerSource, /:title="\$\$\('btn-commit'\)"/);
    assert.doesNotMatch(headerSource, /@click="onCommitSample"/);
    assert.match(headerSource, /:title="\$\$\('btn-submit'\)"/);
    assert.match(headerSource, /@click="onValidate"/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/node/headerSubmitVisibility.test.mjs`

Expected: FAIL because the current Header still contains the `btn-commit` action and `onCommitSample` click binding.

- [ ] **Step 3: Write minimal implementation**

Delete only this `HeaderActionIcon` block from `src/components/Header/index.vue`:

```vue
<HeaderActionIcon
    v-if="!isQcMode"
    :title="$$('btn-commit')"
    :label="$$('btn-commit')"
    :disabled="blocking"
    @click="onCommitSample"
/>
```

Leave the following `btn-submit` / `onValidate` block unchanged.

- [ ] **Step 4: Run tests and build**

Run: `node --test tests/node/headerSubmitVisibility.test.mjs tests/node/messageUtils.test.mjs tests/node/classCatalog.test.mjs`

Expected: all Node tests pass. Then run `npm run build` and expect Vite to finish with exit code 0.

- [ ] **Step 5: Check the patch**

Run: `git diff --check`

Expected: no output and exit code 0.

- [ ] **Step 6: Commit the implementation**

```bash
git add src/components/Header/index.vue tests/node/headerSubmitVisibility.test.mjs
git commit -m "fix: hide header submit button"
```
