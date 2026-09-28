# 场景 iframe 布局组件编排 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将场景 iframe 从递归布局配置渲染迁移为按场景和布局 ID 注册的 Vue 布局组件，并由入口消息管理组件统一适配模板事件与平台消息。

**Architecture:** `index.vue` 校验路由并按 `scenarioType + layoutId` 渲染受控布局组件，同时以 `messages/ScenarioMessageManager.vue` 包裹该动态组件。管理器封装 `PlatformMessageClient`，通过 scoped slot 提供入站 props 与受控事件监听器；入口将二者绑定到布局组件。顶级场景工作台继续独立使用 `ScenarioMessageClient`，不在本模块布局中创建。

**Tech Stack:** Vue 3 Composition API、TypeScript、Vue Router、Vitest、jsdom、现有 `PlatformMessageClient`。

## Global Constraints

- 使用 Vue Composition API 和 `<script setup lang="ts">`，禁止 `any`。
- 新增或修改方法必须有中文用途注释；有业务目的的条件分支必须保留说明注释。
- 模板组件只通过 props 和 typed emits 与父组件交互，不可调用消息客户端、`postMessage` 或访问兄弟 iframe。
- `platformType` 是布局注册项的必填通信身份，值必须属于既有 `ScenarioMessageEndpoint` 的具体平台类型。
- 所有用户可见文案最终进入国际化；本次不新增未被产品确认的界面文案。
- 不新增依赖；测试使用项目已有的 Vitest、jsdom 和 `createApp` 挂载模式。
- 每个任务结束运行目标测试、`yarn type-check` 和受影响文件的 Prettier；不得修改无关文件。

---

## 文件结构

| 文件                                                            | 职责                                                                  |
| --------------------------------------------------------------- | --------------------------------------------------------------------- |
| `src/views/scenario-iframe/type.ts`                             | 用布局组件和 `platformType` 替换递归节点/slot 配置类型。              |
| `src/views/scenario-iframe/layouts/index.ts`                    | 按场景和 layoutId 查询受控布局组件。                                  |
| `src/views/scenario-iframe/index.vue`                           | 仅渲染已解析的布局组件，不再递归渲染配置节点。                        |
| `src/views/scenario-iframe/messages/ScenarioMessageManager.vue` | 封装平台消息客户端，通过 scoped slot 提供布局事件监听器和入站 props。 |
| `src/views/scenario-iframe/layouts/health/*.vue`                | 医疗场景具体布局，组合模板、维护布局状态、处理模板事件。              |
| `src/views/scenario-iframe/layouts/road/*.vue`                  | 道路场景具体布局，迁移现有 `road-2d` 注册项。                         |
| `src/views/scenario-iframe/templates/*.vue`                     | 声明业务 props 和 emits；父模板显式转发嵌套子模板事件。               |
| `src/views/scenario-iframe/messages/platform.js`                | 统一处理文档已定义的收集消息类型，并保留安全验证。                    |
| `src/views/scenario-iframe/**/*.test.ts`                        | 覆盖布局查询、消息映射与关键嵌套事件转发。                            |

### Task 1: 迁移布局注册模型和入口渲染

**Files:**

- Modify: `src/views/scenario-iframe/type.ts`
- Modify: `src/views/scenario-iframe/layouts/index.ts`
- Modify: `src/views/scenario-iframe/layouts/health/index.ts`
- Modify: `src/views/scenario-iframe/layouts/road/index.ts`
- Modify: `src/views/scenario-iframe/index.vue`
- Create: `src/views/scenario-iframe/layouts/index.test.ts`
- Modify: `src/views/scenario-iframe/requirements.md`
- Modify: `src/views/scenario-iframe/场景标注设计.md`

**Interfaces:**

- Consumes: `ScenarioType`、`ScenarioPanelId`、`SCENARIO_TEMPLATE_COMPONENTS`。
- Produces: `ScenarioLayoutConfig`，其结构为 `{ scenarioType, layoutId, platformType, component }`；`getScenarioLayout(scenarioType, layoutId)` 返回该配置或 `undefined`。

- [ ] **Step 1: 写布局注册查询的失败测试**

```ts
import { describe, expect, it } from "vitest";

import { getScenarioLayout } from "./index";

describe("getScenarioLayout", () => {
  it("returns the controlled layout component and platform identity", () => {
    const layout = getScenarioLayout("health", "label-panel");

    expect(layout?.scenarioType).toBe("health");
    expect(layout?.layoutId).toBe("label-panel");
    expect(layout?.platformType).toBe("label");
    expect(layout?.component).toBeDefined();
  });

  it("returns undefined for an unregistered scene or layout", () => {
    expect(getScenarioLayout("unknown", "label-panel")).toBeUndefined();
    expect(getScenarioLayout("health", "unknown")).toBeUndefined();
  });
});
```

- [ ] **Step 2: 运行失败测试**

Run: `yarn test src/views/scenario-iframe/layouts/index.test.ts`

Expected: FAIL，因为现有注册项没有 `platformType`，且仍依赖 `layout` 节点数组。

- [ ] **Step 3: 定义组件式布局类型和注册表**

在 `type.ts` 删除仅供递归配置使用的 `ScenarioLayoutSlot`、`ScenarioLayoutNode` 和面板配置映射类型；保留面板 ID 类型给模板注册表使用。将布局类型收敛为：

```ts
export type ScenarioPlatformType = Exclude<
  ScenarioMessageEndpoint,
  "scenario" | "platform"
>;

export interface ScenarioLayoutConfig {
  scenarioType: ScenarioType;
  layoutId: string;
  platformType: ScenarioPlatformType;
  component: Component;
}
```

将 `health/index.ts`、`road/index.ts` 的每个 layoutId 改为引用同目录布局组件。暂时使用将在 Task 3 创建的组件导入，身份固定为：`label-panel -> label`、`qc -> qc`、`qc-history -> qc-history`、`road-2d -> label`。

- [ ] **Step 4: 简化入口组件**

将 `ScenarioPanelState` 收敛到 `ready`、`message`、`layoutId` 和 `component`。模板只保留：

```vue
<section v-else class="sip__panel" :data-layout-id="panelState.layoutId">
  <component :is="panelState.component" />
</section>
```

删除节点循环、动态 slot、`className/style` 及其仅用于旧配置模型的状态。保留缺参和未知布局空状态的现有行为。

- [ ] **Step 5: 同步需求与设计文档**

确认两份文档都说明以下事实：布局注册项包含 `platformType` 和 `component`；具体布局由单文件组件编排；模板事件不自动冒泡，父模板需显式转发；布局根仅使用 `PlatformMessageClient`，`ScenarioMessageClient` 仅在顶级场景侧运行。

- [ ] **Step 6: 运行验证**

Run: `yarn test src/views/scenario-iframe/layouts/index.test.ts`

Expected: PASS。

Run: `yarn type-check`

Expected: PASS。

- [ ] **Step 7: 格式化并提交**

Run: `yarn prettier --write src/views/scenario-iframe/type.ts src/views/scenario-iframe/layouts/index.ts src/views/scenario-iframe/layouts/health/index.ts src/views/scenario-iframe/layouts/road/index.ts src/views/scenario-iframe/layouts/index.test.ts src/views/scenario-iframe/index.vue src/views/scenario-iframe/requirements.md src/views/scenario-iframe/场景标注设计.md`

```bash
git add src/views/scenario-iframe/type.ts src/views/scenario-iframe/layouts src/views/scenario-iframe/index.vue src/views/scenario-iframe/requirements.md src/views/scenario-iframe/场景标注设计.md
git commit -m "refactor(scenario-iframe): register component layouts"
```

### Task 2: 建立消息管理组件并规范收集消息

> **修订：** 本任务以 `messages/ScenarioMessageManager.vue` 为准，不创建 `layouts/platform-message-manager.ts`。`index.vue` 使用该组件包裹动态布局；组件以 scoped slot 提供 `messageListeners` 和 `messageProps`，入口再以 `v-on`、`v-bind` 绑定到布局。布局只 emit 业务事件，不调用消息管理器。后续任务中所有 `createPlatformMessageManager` 或“布局创建消息管理器”的表述均由此修订替代。

**Files:**

- Create: `src/views/scenario-iframe/messages/ScenarioMessageManager.vue`
- Create: `src/views/scenario-iframe/messages/ScenarioMessageManager.test.ts`
- Modify: `src/views/scenario-iframe/messages/platform.js`
- Modify: `src/views/scenario-iframe/type.ts`
- Modify: `src/views/scenario-iframe/requirements.md`
- Modify: `src/views/scenario-iframe/场景标注设计.md`

**Interfaces:**

- Consumes: `PlatformMessageClient`、`ScenarioPlatformType`、`ScenarioAnnotation`、`ScenarioContext`。
- Produces: `ScenarioMessageManager`，通过默认 scoped slot 提供 `{ messageListeners, messageProps }`；入站状态为 `annotations`、`context`、`collectRequest`，出站监听器由注册项 `messageEvents` 生成。

- [ ] **Step 1: 写消息管理器的失败测试**

通过 `vi.mock("../messages/platform")` 替换消息客户端，并断言管理器不让布局直接依赖浏览器消息细节：

```ts
it("forwards a layout event to the platform client", () => {
  const manager = createPlatformMessageManager({ platformType: "label" });

  manager.post("SELECT_OBJECT", { objectId: "object-1" });

  expect(mockPost).toHaveBeenCalledWith("SELECT_OBJECT", {
    objectId: "object-1",
  });
});

it("passes an annotation received from scenario to the layout callback", () => {
  const onAnnotationAdd = vi.fn();
  createPlatformMessageManager({ platformType: "label", onAnnotationAdd });

  receivedOptions.onAnnotationAdd({
    annotationId: "a-1",
    annotationName: "A",
    annotation: {},
  });

  expect(onAnnotationAdd).toHaveBeenCalledWith(
    expect.objectContaining({ annotationId: "a-1" }),
  );
});
```

- [ ] **Step 2: 运行失败测试**

Run: `yarn test src/views/scenario-iframe/layouts/platform-message-manager.test.ts`

Expected: FAIL，因为消息管理器文件尚不存在。

- [ ] **Step 3: 实现消息管理器**

实现一个不持有 Vue 响应式状态的薄封装。状态属于布局组件，管理器只负责注册/销毁和协议适配：

```ts
export function createPlatformMessageManager(
  options: PlatformMessageManagerOptions,
): PlatformMessageManager {
  const client = new PlatformMessageClient({
    type: options.platformType,
    onAnnotationAdd: options.onAnnotationAdd,
    onAnnotationsSync: options.onAnnotationsSync,
    onContextChange: options.onContextChange,
    onCollectRequest: options.onCollect,
    onMessage: options.onMessage,
  });

  return {
    init: () => client.init(),
    destroy: () => client.destroy(),
    post: (type, payload, options) => client.post(type, payload, options),
    request: (type, payload, options) => client.request(type, payload, options),
    removeAnnotation: (annotationId) => client.removeAnnotation(annotationId),
    activateAnnotation: (annotationId) =>
      client.activateAnnotation(annotationId),
  };
}
```

每个对外函数添加中文用途注释。不要在管理器中新增业务事件名称或维护模板状态。

- [ ] **Step 4: 统一收集消息分发**

`PlatformMessageClient.handleMessage` 当前只识别 `COLLECT_REQUEST`，而需求已定义 `COLLECT_SAVE_DATA` 和 `COLLECT_SUBMIT_DATA`。将其改为：收到前两种类型时分别调用 `onCollectRequest({ mode: "save" })` 和 `onCollectRequest({ mode: "submit" })`；保留 `COLLECT_REQUEST` 仅作为兼容入口，并要求其 payload 有效的 `mode`。无效模式直接交给 `onMessage`，不触发收集回调。

- [ ] **Step 5: 运行验证**

Run: `yarn test src/views/scenario-iframe/layouts/platform-message-manager.test.ts`

Expected: PASS。

Run: `yarn type-check`

Expected: PASS。

- [ ] **Step 6: 格式化并提交**

Run: `yarn prettier --write src/views/scenario-iframe/layouts/platform-message-manager.ts src/views/scenario-iframe/layouts/platform-message-manager.test.ts src/views/scenario-iframe/messages/platform.js src/views/scenario-iframe/type.ts src/views/scenario-iframe/requirements.md src/views/scenario-iframe/场景标注设计.md`

```bash
git add src/views/scenario-iframe/layouts/platform-message-manager.ts src/views/scenario-iframe/layouts/platform-message-manager.test.ts src/views/scenario-iframe/messages/platform.js src/views/scenario-iframe/type.ts src/views/scenario-iframe/requirements.md src/views/scenario-iframe/场景标注设计.md
git commit -m "feat(scenario-iframe): add layout message manager"
```

### Task 3: 实现医疗标签布局和模板事件链

**Files:**

- Create: `src/views/scenario-iframe/layouts/health/label-panel.vue`
- Create: `src/views/scenario-iframe/layouts/health/label-panel.test.ts`
- Modify: `src/views/scenario-iframe/templates/object-form.vue`
- Modify: `src/views/scenario-iframe/templates/label-form.vue`
- Modify: `src/views/scenario-iframe/templates/property-form.vue`
- Modify: `src/views/scenario-iframe/type.ts`

**Interfaces:**

- Consumes: `createPlatformMessageManager`、模板组件和 `ScenarioAnnotation`。
- Produces: `ObjectForm` 的 `select-object` 事件、`LabelForm` 的同名转发事件，以及 `HealthLabelPanel` 到 `PlatformMessageClient.post("SELECT_OBJECT", { objectId })` 的映射。

- [ ] **Step 1: 写嵌套事件转发的失败测试**

使用现有 `createApp` 挂载方式，给 `ObjectForm` 提供一个最小交互入口，触发后验证布局最终发送一次消息：

```ts
it("forwards object selection through label form to the layout manager", async () => {
  const { container } = mountHealthLabelPanel();

  container
    .querySelector<HTMLButtonElement>("[data-object-id='object-1']")
    ?.click();
  await nextTick();

  expect(mockManager.post).toHaveBeenCalledWith("SELECT_OBJECT", {
    objectId: "object-1",
  });
});
```

- [ ] **Step 2: 运行失败测试**

Run: `yarn test src/views/scenario-iframe/layouts/health/label-panel.test.ts`

Expected: FAIL，因为医疗标签布局和模板 emits 尚未实现。

- [ ] **Step 3: 给模板定义最小业务接口**

在 `type.ts` 定义 `ScenarioObjectSelection`，至少包含 `objectId`。`ObjectForm` 使用 typed `defineEmits<{ selectObject: [selection: ScenarioObjectSelection] }>()` 发出选择事件；`LabelForm` 监听子组件的事件并用具名 `handleSelectObject` 函数再次 emit。`PropertyForm` 只接收当前选择对象的 `objectId?: string`，不得修改 prop。

模板内的交互入口仅服务当前可观察行为，不提前实现对象列表或模拟后端数据。若当前模板尚无真实选择控件，测试通过 `ObjectForm` 暴露的最小命令事件驱动，不引入硬编码业务样本。

- [ ] **Step 4: 实现 `HealthLabelPanel` 编排**

布局组件使用 `LabelForm` 包裹 `ObjectForm`，并渲染 `PropertyForm`。在 `onMounted` 调用 `messageManager.init()`，在 `onBeforeUnmount` 调用 `destroy()`。将消息回调更新到布局内部的 `ref`：

```ts
/** 将对象模板的选择结果同步给属性面板并通知顶级场景。 */
function handleSelectObject(selection: ScenarioObjectSelection) {
  activeObjectId.value = selection.objectId;
  messageManager.post("SELECT_OBJECT", selection);
}
```

`onAnnotationAdd`、`onAnnotationsSync` 和 `onContextChange` 各自更新独立状态；只有模板实际需要时才下发对应 prop。收集回调由该布局返回其参与状态和数据，不在保存模式强制校验。

- [ ] **Step 5: 运行验证**

Run: `yarn test src/views/scenario-iframe/layouts/health/label-panel.test.ts src/views/scenario-iframe/layouts/platform-message-manager.test.ts`

Expected: PASS。

Run: `yarn type-check`

Expected: PASS。

- [ ] **Step 6: 格式化并提交**

Run: `yarn prettier --write src/views/scenario-iframe/layouts/health/label-panel.vue src/views/scenario-iframe/layouts/health/label-panel.test.ts src/views/scenario-iframe/templates/object-form.vue src/views/scenario-iframe/templates/label-form.vue src/views/scenario-iframe/templates/property-form.vue src/views/scenario-iframe/type.ts`

```bash
git add src/views/scenario-iframe/layouts/health/label-panel.vue src/views/scenario-iframe/layouts/health/label-panel.test.ts src/views/scenario-iframe/templates/object-form.vue src/views/scenario-iframe/templates/label-form.vue src/views/scenario-iframe/templates/property-form.vue src/views/scenario-iframe/type.ts
git commit -m "feat(scenario-iframe): orchestrate health label layout"
```

### Task 4: 迁移其余布局并完成回归

**Files:**

- Create: `src/views/scenario-iframe/layouts/health/qc.vue`
- Create: `src/views/scenario-iframe/layouts/health/qc-history.vue`
- Create: `src/views/scenario-iframe/layouts/road/road-2d.vue`
- Create: `src/views/scenario-iframe/layouts/health/qc.test.ts`
- Create: `src/views/scenario-iframe/layouts/health/qc-history.test.ts`
- Create: `src/views/scenario-iframe/layouts/road/road-2d.test.ts`
- Modify: `src/views/scenario-iframe/layouts/health/index.ts`
- Modify: `src/views/scenario-iframe/layouts/road/index.ts`

**Interfaces:**

- Consumes: Task 1 的组件式布局注册和 Task 2 的消息管理器。
- Produces: 所有当前已注册 layoutId 都有可加载的单文件组件，并具有与其 `platformType` 一致的平台通信身份。

- [ ] **Step 1: 写各布局加载与身份测试**

```ts
it.each([
  ["health", "qc", "qc"],
  ["health", "qc-history", "qc-history"],
  ["road", "road-2d", "label"],
] as const)(
  "registers %s/%s for platform %s",
  (scenarioType, layoutId, platformType) => {
    const layout = getScenarioLayout(scenarioType, layoutId);

    expect(layout?.platformType).toBe(platformType);
    expect(layout?.component).toBeDefined();
  },
);
```

- [ ] **Step 2: 运行失败测试**

Run: `yarn test src/views/scenario-iframe/layouts/index.test.ts`

Expected: FAIL，直到每项被迁移为单文件布局组件并补齐 `platformType`。

- [ ] **Step 3: 创建轻量布局组件**

每个组件只组合其已有模板，并创建与注册 `platformType` 一致的 `messageManager`。`qc.vue` 使用 `QcForm`，`qc-history.vue` 使用 `QcHistory`；`road-2d.vue` 组合现有标签、对象和属性模板。各布局均实现 `onMounted/init` 与 `onBeforeUnmount/destroy`，并把需要的入站状态以 props 交给模板。

不得复制 `HealthLabelPanel` 的对象选择映射；道路场景的具体事件名称仅在该场景有明确业务定义时新增。没有业务事件时，布局只建立消息生命周期和上下文接收。

- [ ] **Step 4: 运行完整验证**

Run: `yarn test src/views/scenario-iframe/layouts/index.test.ts src/views/scenario-iframe/layouts/platform-message-manager.test.ts src/views/scenario-iframe/layouts/health/label-panel.test.ts src/views/scenario-iframe/layouts/health/qc.test.ts src/views/scenario-iframe/layouts/health/qc-history.test.ts src/views/scenario-iframe/layouts/road/road-2d.test.ts`

Expected: PASS。

Run: `yarn type-check`

Expected: PASS。

Run: `yarn lint`

Expected: PASS。

- [ ] **Step 5: 格式化并提交**

Run: `yarn prettier --write src/views/scenario-iframe/layouts`

```bash
git add src/views/scenario-iframe/layouts
git commit -m "refactor(scenario-iframe): migrate scene layout components"
```

## Plan Self-Review

- Spec coverage: Task 1 covers受控组件布局、入口解析和 `platformType`；Task 2 covers消息边界、生命周期和收集消息不一致；Task 3 covers模板 emits 的逐层转发和医疗场景状态编排；Task 4 covers当前所有注册场景和回归。
- Placeholder scan: 所有任务均定义了文件、接口、命令和可验证行为；未包含待定实现占位。
- Type consistency: `ScenarioLayoutConfig.platformType`、`createPlatformMessageManager`、`ScenarioObjectSelection` 和 `select-object` 在后续任务使用时与其定义保持一致。
