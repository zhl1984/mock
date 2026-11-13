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

正式面板按标签分组展示属性，支持默认值、只读与独立编辑。`annotation-draft` 和 `annotation-submit` 均收集 `{ GLOBAL }`，每个标签包含 `labelId`、`name`、`labelAttributes`；配置未就绪时收集无效。保存和提交由宿主执行，面板不直接写入。

全局标签面板通过 URL 的 `mode` 区分四种模式：`annotation`（默认）和 `re` 可编辑业务表单（遵循字段只读配置），`qc` 和 `readonly` 禁用全部业务表单项。模式切换即时生效并保留临时值，只读模式的表单变更事件不会修改数据；缺省模式为 annotation，未知模式不开放编辑。当前面板没有质检区域，不额外展示质检表单。

在[新开发面板验证](./platform/validation.md)中，使用真实任务、样本 ID，分别加载 `embodied/:taskId/:itemId?layoutId=global-label-panel&mode=annotation`、`mode=re`、`mode=qc` 和 `mode=readonly` 对应地址，验证可编辑与禁用状态。可通过 `annotation-draft` 收集检查快照；此操作不会保存数据。

正式地址为 `/scenario-iframe/embodied/:taskId/:itemId?layoutId=global-label-panel`，通过 `getLabelConfig(taskId, "GLOBAL")` 加载真实配置。本站仅提供隔离协议演练，不加载此业务页面或查询真实任务。

## 具身智能动作属性面板

窄面板中帮助提示与触发按钮右侧对齐，箭头指向按钮中心；时段取时按钮固定为 32px 正方形图标按钮。

时段范围的两个输入框视为一个组合表单项，校验提示在整项下方左对齐，只显示一次；动作标签与动态属性各自在对应输入框下方展示校验提示。

布局验证覆盖 360px 窄面板与独立页：基础字号 14px、标题 16px，页头和操作按钮固定，中间内容单独滚动。标注/返修模式允许先输入时间；标签配置未就绪时禁用标签选择及完成确认，加载失败可点击“重试加载标签配置”，重试保留草稿。

入口为 `embodied/:taskId/:itemId?layoutId=action-property-panel&mode=annotation`，通信身份为 `property`。初始无动作标签和属性，标题为“未操作片段”；选择标签后显示对应属性。标签配置由面板获取，当前暂展示接口全部返回标签（后端尚未支持 ACTION_SEGMENT 筛选），已有片段由场景或 object 初始化。`annotation`（默认）与 `re` 可编辑，`qc` 与 `readonly` 禁用；无质检表单和历史请求。

| 方向                         | 消息                       | 载荷及行为                                                          |
| ---------------------------- | -------------------------- | ------------------------------------------------------------------- |
| property → object            | ACTION_PROPERTY_FORM_READY | 无载荷；监听与配置准备好后请求初始片段                              |
| object / scenario → property | ACTION_PROPERTY_FORM_SYNC  | `{ labelId, start, end, status, values }`，完整回显、不回发         |
| property → scenario          | CURRENT_TIME               | 请求无载荷，场景回执 `{ time: number }`，秒数不四舍五入             |
| 双向 property ↔ scenario    | ACTION_SEGMENT_CHANGE      | `{ labelId, start, end, status }`，单向通知无需回复；外部更新不回发 |
| property → object            | ACTION_PROPERTY_FORM_SYNC  | 属性、标签或确认状态变化后的完整片段快照                            |
| property → scenario          | ACTION_REMOVE              | `{ labelId }`，二次确认后发出并清空表单                             |

`start` / `end` 可为 null，`labelId` 为数字或 null，`status` 为 `pending` / `confirmed`，`values` 为属性 ID 到值的对象。确认需时间非负且最多三位小数、结束晚于开始、动作标签和必填属性均合法；修改已确认内容恢复 pending。切换标签清空属性。

在[新开发面板验证](./platform/validation.md)添加 property 卡片加载此地址，发送 `ACTION_PROPERTY_FORM_SYNC` 到 property 可回显完整片段，观察确认、编辑、删除的真实消息。CURRENT_TIME 需要场景实现请求回执，片段面板需用 object 身份处理就绪并返回初始化；验证页不会伪造这些业务回执。保存由场景负责，本面板不直接写入业务接口。

## 双方联调

具身智能新增[标注对象面板](./platform/annotation-objects.md)（label），包含 NORMAL 标签绘图请求、当前片段对象卡片、跨帧关联和 FRAME 收集；可在新开发面板验证页加载真实业务入口。

[通信约定与类型参考](./types.md)定义双方边界。[完整 Demo](./demo.md)提供场景与平台的组合工作台，支持全屏，每次行为输出消息与回执。

场景与平台 iframe 必须同源，使用 HTTP(S)。本站不执行真实业务请求，不修改原 SDK 或绕过登录。
