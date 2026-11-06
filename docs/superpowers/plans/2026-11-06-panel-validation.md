# 新开发面板验证实施计划

**Goal:** 在平台侧提供真实面板开发联调入口。

**Architecture:** 独立验证页面组合事件发送与动态面板卡片；共用一个真实场景客户端，卡片自行维护 iframe，父组件维护会话与日志。

**Tech Stack:** Vue 3、TypeScript、Ant Design Vue、VitePress。

- [x] 更新 demo 需求；验证同源 URL、平台身份与非法 JSON 的回归测试。
- [x] 增加面板卡片与验证页面，使用 createIframe/removeIframe/post/collectData，处理加载竞争与卸载。
- [x] 在已支持面板后加入导航与文档，说明同源代理、业务参数和就绪区别。
- [x] 执行相关 Vitest（11 项通过）、Prettier、ESLint、demo 类型检查与构建；检查改动范围。未进行真实业务面板的浏览器联调。
