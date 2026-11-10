# 通用规则与模板绑定 Implementation Plan

**Goal:** 规则不再绑定标签，属性由规则自身维护；普通模板的自定义标签可独立启用并绑定多条规则。

**Architecture:** 规则 API 局部合并通用 Mock 与既有真实记录，旧规则编辑时转换属性，保存为本地覆盖。规则表单复用 IF/THEN 面板。模板绑定存入原完整快照，通过独立配置组件读取规则列表。

**Tech Stack:** Vue 3、TypeScript、Ant Design Vue、Pinia、Vitest、项目统一 Mock 文件存储，无新增依赖。

**Spec:** ../specs/2026-10-28-generic-rules-template-binding-design.md

## 全局约束

- 仅自定义标签，不扩展具身作用域或全局标签；绑定不是执行器。
- 本地文件保存，远端构建内置；不使用浏览器业务持久化。
- 保留原路由、鉴权、真实旧规则接口；加载失败显式反馈。
- 不修改0008快照、不提交、不推送；按既定约定不主动浏览器验证。
- 本会话顺序执行，不创建子代理或新工作树。

## 1. 通用规则数据兼容

文件：src/api/rule.ts、src/api/generic-rule-design.ts、src/api/generic-rule-design.test.ts、src/api/mock-storage-keys.ts、mock/data/generic-rule-design-v1.json。

- [x] 编写并运行失败测试：无标签规则保存重读、与真实规则合并、旧ID覆盖删除不复活、损坏文件与写入失败。
- [x] 规则属性使用已有LabelAttribute结构作为界面属性模型，条件ID仅在本规则内生效；API局部适配，不伪造labelId。
- [x] 新规则负数ID，旧规则正数ID覆盖；序号及删除状态同一文件原子保存。
- [x] API真实列表与Mock合并后统一筛选分页；详情优先本地覆盖，真实异常不被样例掩盖。
- [x] 保存通用规则校验属性名称、类型、枚举及条件引用和值，旧接口调用保持原契约。

## 2. 规则表单

文件：src/views/rule-center/components/RuleModal.vue、src/components/AttributeEditor/AttributeEditor.vue、generic-rule-form.ts、相关.test.ts、src/locales/messages/generic-rules.ts。

- [x] 为新建/编辑/查看移除选择标签、维护通用属性和保存写失败编写失败测试。
- [x] 新增属性行与枚举选项编辑；名称/类型/选项校验，引用中的属性删除确认，改类型清空条件值。
- [x] 旧规则仅在兼容加载时读取旧标签详情，属性缺失保留源数据并报错；不再生成标签选择器。
- [x] IF/THEN复用原面板与运算符、布尔/JSON值处理；搜索只用规则名与描述。
- [x] 新建、编辑、查看运行相同组件；读取失败提供重试并禁用保存。

## 3. 模板绑定

文件：src/views/label-management/components/LabelRuleBindings.vue、rule-bindings.ts、editor-model.ts、editor-storage.ts、LabelTemplateEditor.vue、form/index.vue及测试。

- [x] 测试旧快照默认关闭，按ID保存重开、失效规则、复制/删除标签、只读、多选及JSON导出。
- [x] LabelTemplateEditorData增加可选labelRuleBindings，每项labelId/enabled/ruleIds；验证结构，旧数据保持兼容。
- [x] 普通模板新增rules页签，每个自定义标签一行开关和规则多选；具身模板导航不变。
- [x] 配置组件通过API读取和重试规则列表；失效ID可识别、不可换绑，启用空项或失效项阻止保存。
- [x] 主编辑器保存前再读规则检查，关闭状态保留答案；新增默认关闭、复制深拷贝、删除同步移除。
- [x] 查看页从完整快照展示只读绑定；导出复用完整草稿。

## 4. 文档和验证

- [x] 同步规则、标签模板需求及PRD，不新增修订记录；明确Mock范围及执行器边界。
- [x] 运行相关业务/组件回归、Prettier、ESLint、完整类型检查及构建；如实区分既有失败。
- [x] 自审变更，不修改无关文件或用户快照，交付可刷新验收的结果。

## 执行结果

规则、模板、场景、Mock存储及PRD检查分组145项通过；具身API与工作台回归114项通过。格式、ESLint、生产构建通过，本地HTTP只读检查新组件编译及Mock记录返回200。完整类型检查仍由模型配置页面既有模板语法和Vite配置导入扩展名问题阻塞；额外内存诊断未改写这些源文件。一次并行扩展回归的具身提交测试存在等待写入时序问题，单项及完整具身分组复跑均通过，未改业务实现。
