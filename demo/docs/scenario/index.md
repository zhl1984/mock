# Scenario SDK

## 当前模式规则

统一使用以下四种模式，未传 mode 时默认 annotation。本规则替代旧的 quality / view 模式约定；旧名称不作为新协议可选值。本文历史记录中与本规则冲突的模式描述以本节为准；本次为需求与文档调整，不代表运行时代码已经完成迁移。

| mode               | 模式 | 业务属性表单                   | 质检表单（如有）                 |
| ------------------ | ---- | ------------------------------ | -------------------------------- |
| annotation（默认） | 标注 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| re                 | 返修 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| qc                 | 质检 | 全部禁用                       | 可填写、选择，不加载历史质检信息 |
| readonly           | 只读 | 全部不可操作                   | 不展示                           |

首次加载、模式切换均应用对应权限；模式切换不得将历史质检信息带入 qc 表单。禁用状态须同时阻止变更回调写入；隐藏区域不保留占位。没有质检区域的面板无需额外新增。验收覆盖默认模式、四种显式模式、切换后的权限与质检显隐，以及 qc 不加载历史质检信息。

按开发职责阅读：场景负责组织工作台与业务流转；平台负责面板展示、交互、数据校验与消息配合。

## 场景侧

从[接入 SDK](./quickstart.md)开始，依次完成初始化、创建平台业务面板和消息通信。通过 [API 接口](./api.md)了解请求能力，通过内置业务 API 学习标注同步、暂存提交和质检审核的完整实现，再阅读[自定义业务](./events.md)开发三条通信链路，最后运行[场景侧 Demo](./scene-demo.md)。

## 平台侧

从[开发一个面板](./platform/development.md)开始，学习注册布局、就绪通知、消息收发和收集器。查阅[已支持的面板](./platform/panels.md)的完整通信契约，并使用[平台侧 Demo](./platform/demo.md)演练。

## 具身智能全局标签面板

本面板已实现四种模式：省略 `mode` 等同 `annotation`，`re` 返修可编辑，`qc` 与 `readonly` 禁用属性；当前没有质检表单且不加载历史质检信息。验证默认行为时可移除 URL 的 `mode` 参数。其他面板的迁移状态以各自契约为准。

在[已支持的面板](./platform/panels.md)中选择“具身智能平台 / global-label-panel”，查看 `embodied/global-label-panel` 的接入契约。

正式面板按标签分组展示属性，支持默认值、只读与独立编辑。`annotation-draft` 和 `annotation-submit` 均收集 `{ frames: [], globalLabelAttributes }`，每个标签包含 `labelId`、`name`、`labelAttributes`；配置未就绪时收集无效。保存和提交由宿主执行，面板不直接写入。

全局标签面板通过 URL 的 `mode` 区分四种模式：`annotation`（默认）和 `re` 可编辑业务表单（遵循字段只读配置），`qc` 和 `readonly` 禁用全部业务表单项。模式切换即时生效并保留临时值，只读模式的表单变更事件不会修改数据；缺省模式为 annotation，未知模式不开放编辑。当前面板没有质检区域，不额外展示质检表单。

在[新开发面板验证](./platform/validation.md)中，使用真实任务、样本 ID，分别加载 `embodied/:taskId/:itemId?layoutId=global-label-panel&mode=annotation`、`mode=re`、`mode=qc` 和 `mode=readonly` 对应地址，验证可编辑与禁用状态。可通过 `annotation-draft` 收集检查快照；此操作不会保存数据。

正式地址为 `/scenario-iframe/embodied/:taskId/:itemId?layoutId=global-label-panel`，通过 `getLabelConfig(taskId, "GLOBAL")` 加载真实配置。本站仅提供隔离协议演练，不加载此业务页面或查询真实任务。

## 双方联调

[通信约定与类型参考](./types.md)定义双方边界。[完整 Demo](./demo.md)提供场景与平台的组合工作台，支持全屏，每次行为输出消息与回执。

场景与平台 iframe 必须同源，使用 HTTP(S)。本站不执行真实业务请求，不修改原 SDK 或绕过登录。
