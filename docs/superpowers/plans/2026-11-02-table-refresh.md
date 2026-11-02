# Table 刷新实现计划

**目标：** 通过 :onRefresh 回调传入当前查询快照，与 filter 共用加载函数。

**架构：** Table 保持查询状态，页面负责请求、异常处理和 loading；使用 onRefresh 回调 Prop 判断展示并调用，不声明 refresh 事件。

**技术栈：** Vue 3、TypeScript、Ant Design Vue、Vitest；无新增依赖。

- [x] 更新需求，明确事件、状态和分页边界。
- [x] 添加关键行为回归，运行并确认因缺少刷新入口失败。
- [x] 修改 types.ts、index.vue 和中文语言包，实现仅发送查询快照的刷新事件，不区分模式或干预数据更新规则。
- [x] 执行测试、格式、ESLint 和类型检查，审查最终 diff。

简化后验证结果：Table 18 项测试通过；类型检查、修改文件 Prettier 和 ESLint 通过。
独立审查发现 loading 对象默认 spinning 的兼容问题，已通过失败测试复现并修正。
