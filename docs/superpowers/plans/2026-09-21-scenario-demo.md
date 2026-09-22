# ScenarioDemo 实施计划

**目标：** 提供本地 HTML 场景测试入口，交互结果输出 console。

**方案：** 单文件原生 HTML，复用 ScenarioMessageClient；使用同源平台地址，保留已打开 iframe 以测试中继。不调整平台业务或公共协议。

1. 更新页面 requirements.md，记录用户确认的模拟范围、字段和验收条件。
2. 新建 ScenarioDemo.html，实现空列表、内联编辑表单、单选与删除；暂存/保存输出快照。
3. 接入同源 iframe 注册、加载后同步、可信消息日志、删除/激活与状态缓存；质检面板按需创建并保留。
4. 运行定向 Prettier、脚本 ESLint、类型检查及现有消息测试，使用 jsdom 执行 Demo 交互检查；报告未覆盖的真实浏览器/接口联调。
