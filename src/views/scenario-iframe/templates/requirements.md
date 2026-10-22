# 场景公共表单模板需求

## 目标与职责

第一阶段在本目录完善 LabelForm、ObjectForm、PropertyForm。模板只接收视图模型、展示和编辑数据、执行表单校验并发出事件；路由、请求、对象状态、iframe 通信与收集由 layout 负责。详细实施顺序见 [第一阶段计划](../../../../docs/requirements/scenario-iframe/phase-one-development-plan.md)。

## LabelForm 与 ObjectForm 首轮交互

- `LabelForm` 只负责标签列表、标签激活和展开状态，通过作用域插槽提供当前标签；不直接导入或嵌入 `ObjectForm`。layout 可按工作台需要组合默认对象模板或工作台自定义组件。
- Demo 在平台 iframe 标题处分别切换标签和对象组件：`demo` 使用保留的 `layouts/demo/templates` 组件，`templates` 使用本目录公共组件。两个选择相互独立，切换时不重建 iframe，当前标签、对象、属性和标注选择由 layout 保持。
- `ObjectForm` 负责对象选择/取消、重命名、关联标注选择和动作事件；不持有业务对象集合，也不调用 API。未接通的关联/合并操作不显示为可执行按钮。
- 每个对象有可选 `visible` 展示状态，未提供时按可见处理。模板显隐事件为 `{ objectId, visible }`，由 layout 查找关联标注、更新状态并向场景发送 `{ annotationIds, visible }`；隐藏当前选中标注时同步取消场景激活。单个对象包含多条标注时，只清除已隐藏标注的激活，其他可见标注仍可选择。
- 删除对象先二次确认，再提交列表变化和删除事件。Demo layout 按对象关联标注 ID 请求场景删除所有关联标注，并清除已删除对象的激活状态。删除单个标注仍沿用 Demo 现有场景删除流程，不宣称为仅解绑关系。
- 对象模板的显隐、删除操作按单个对象工作；标签模板可用 `objectActions` 启用该标签下全部对象的显隐与确认删除，layout 聚合数量与可见状态并执行。删除对象不删除标签配置。跨帧分组、追踪 ID、批量属性编辑和工作台绘制器命令仍由具体工作台 layout 处理，不能把重命名等同于修改 trackId。
- `disabled` 禁止名称与删除修改，仍允许查看、选择和临时显隐；Demo 在 quality/view 向公共模板传入只读标志。显隐能力使用 `visibilityEnabled` 显式启用，尚未接通消息的工作台默认不显示按钮。

验收覆盖两个切换器独立选择与状态保持、对象重命名和显隐事件、确认后删除及关联标注清理、隐藏选中标注后取消激活，以及公共模板不依赖 Demo 或具体工作台。

## 本次 PropertyForm 调试基座

- 增加可选 `schema: DynamicFormField[]`，类型直接复用 `src/dynamic-form/types.ts`，不修改七种类型定义。
- schema 存在时复用 `DynamicFormPanel`，支持 RADIO、MULTI_SELECTION、DROPDOWN、TEXT、NUMBER、DATE、BOOLEAN；空 schema 展示空表单，不回退到 attributes。
- 未传 schema 时保留现有 attributes 简化渲染和 `validateValues(attributes, values, showErrors?)` 契约。attributes 定义为公共展示模型，不依赖已移除的 API 类型或 demo 类型。
- `values=null` 表示未选择对象；`{}` 表示已选择但尚未填值，仍需显示字段。组件不加载 mock、不应用 schema.value 默认值、不注册通信。
- `change` 仍返回单字段补丁 `{ [fieldId]: value }`，清空值、0、false、数组均保留原类型，不等待失焦或校验通过。
- schema 模式的 `validateValues` 使用当前 schema 与传入值，返回 `{field,message}[]`；showErrors=true 时调用旧渲染器公开的 `validate(): void` 展示错误，不把其返回值当校验结果。
- `disabled` 表示整体只读，优先于字段 readOnly；`theme` 显式传入 light/dark。模板自身不读路由或主题 store。
- 旧渲染器仍按直接父值判断显示、校验全部 schema，且空日期的控件显示不代表已填业务值。本次保持这些旧行为，最终联动和校验规则在后续子阶段确认。

## 状态、接口与验收

父级持有唯一业务 values；模板本地快照只用于连续输入。切换对象/取消选择后清理旧校验状态。无网络请求、无后端持久化，不将 demo schema 当作后端 config 的正式解析规则。

验收覆盖七种真实控件、字段与整体只读、主题透传、0/false/数组/日期时间回显与补丁、空对象、提交错误提示、父级回填不触发编辑事件。原属性调用方式继续可用，原 demo 模板不修改。
