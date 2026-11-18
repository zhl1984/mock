# 平台 401 内置登录通知实施计划

1. 纯导航提取到 src/router/toLogin.ts，不包含消息逻辑。
2. 请求层直接处理：嵌入窗口通知 top，顶层调用纯导航，不增加 SDK 登录封装。
3. 顶层场景实例在 onMessage 内沿用现有来源校验后调用 toLogin，不增加全局监听器。
4. SDK Fetch 保留 401 rejection，包括导航失败及响应体不可读。
5. 更新接入文档并验证测试、类型、Lint 和 IIFE/ESM 构建依赖。

实现职责：SDK 请求层（http-sdk.ts）直接判断 window.top，嵌入窗口发送 TO_LOGIN，顶层直接调用 router/toLogin；不增加 SDK 登录封装。TO_LOGIN 接收保留在现有场景消息模块，顶层场景实例在 onMessage 内验证并直接调用同一纯导航方法。
