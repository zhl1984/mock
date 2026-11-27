# 初始化 · ScenarioMessageClient 等

构造时立即注册监听，无需 init()。一个工作台维护一个实例，卸载时销毁。

| 选项                | 默认值   | 用途                                                 |
| ------------------- | -------- | ---------------------------------------------------- |
| params              | 当前 URL | taskId、itemId、taskMode、itemMode；显式配置覆盖 URL |
| log                 | true     | 日志，不控制请求发送                                 |
| context.theme       | light    | light / dark                                         |
| context.locale      | zh-CN    | 平台支持的语言标识                                   |
| onAnnotationsRemove | 未设置   | annotationIds 数组，更新本地数据与绘制               |
| onAnnotationActive  | 未设置   | annotationId，定位、高亮或清空                       |
| onMessage           | 未设置   | 完整业务消息                                         |

```js
// 一个工作台维护一个实例，参数由接入项目提供。
const client = new ScenarioMessageClient({
  params: {
    taskId,
    itemId,
    taskMode: "ANNOTATION",
    itemMode: "1",
  },
  context: { theme: "light", locale: "zh-CN" },
  onMessage(message) {
    // 自定义消息由场景按约定实现业务。
    console.log("场景收到消息", message);
  },
});
client.setContext({ theme: "dark", locale: "zh-CN" });
client.setTheme("light");
client.setLocale("zh-CN");
```

创建 iframe 时，SDK 将宿主提供的 `taskMode`、`itemMode` 补入 URL，显式 query 优先。例如 `?layoutId=label-panel&taskMode=QUALITY&itemMode=0` 表示质检任务中的不可编辑样本。任务模式支持 `ANNOTATION | QUALITY | REWORK | READONLY`，样本可编辑时传 `1`。主题与语言也通过 URL 初始化，后续变化通过消息广播。

具身标注表单在 `taskMode=QUALITY` 或 `itemMode` 不为 `1` 时只读；其他有效任务模式且 `itemMode=1` 时可编辑。只读时仍可浏览和定位画面对象。未传新权限参数的旧接入方继续使用原有 `mode` 规则。

## 平台面板深色外观

平台 `scenario-iframe` 面板在 `dark` 下采用深蓝灰配色：页面及面板 `#0B1220`、输入控件 `#0F1726`、普通对象卡片及浮层 `#111C2D`、选中项 `#102340`。控件边框为 `#2A405D`，分隔线为 `#20314A`。该配色仅作用于平台场景 iframe，浅色主题、管理页面和宿主自身主题不变；modal iframe 的文档背景仍透明。

接入和消息契约不变：初次打开在 URL 传入 `theme=dark`，运行期间使用上例中的 `client.setContext({ theme: "dark", locale: "zh-CN" })` 或 `client.setTheme("dark")`。在面板联调示例中切换主题，检查对象列表、属性输入框和下拉浮层同步变色，再切回 `light` 检查原浅色外观。

## 回调处理

删除、激活在内置回调之后也进入 onMessage，避免重复业务动作。响应平台激活时不要再次回发相同消息，避免循环。SDK 不缓存 PLATFORM_STATE_SYNC。

## 登录失效（TO_LOGIN）

平台 Axios（http.ts）或 SDK Fetch（http-sdk.ts）收到 HTTP 401 时，嵌入窗口直接向 window.top 发送 TO_LOGIN，顶层本地失效直接调用纯导航。请求始终 reject HTTP 401，包括导航失败或响应体不可读的情况。中间 iframe 不跳转，不通知 parent。

消息契约：{ channel: "scenario-annotation", protocolVersion: "1.0", type: "TO_LOGIN", target: "scenario", source: 平台身份或 "platform" }，无 payload，不传递登录地址或凭据。source 使用发送窗口 data-scenario-platform-type，未设置时使用 platform。

场景页面本身为顶层，TO_LOGIN 由 ScenarioMessageClient.onMessage 沿用现有同源、已登记窗口及 source 身份校验后调用 toLogin。跨源、非后代或身份不匹配的消息被忽略。通知不进入业务 onMessage，也不向其他平台中继，监听随场景实例创建和销毁，不额外注册全局监听器。

纯导航位于 src/router/toLogin.ts，不发送消息，不引入 Router、Vue 或 Pinia。读取顶层 sessionStorage 的 login-platform，2 跳 /admin/login，其他值跳 /login；保留构建 BASE_URL，默认无返回地址，仅显式传参时附加 redirect。已在登录页不重复跳转。IIFE 与 ESM 均支持。

验收：任一业务请求返回 401，确认只有 top 跳转且请求失败；使用场景客户端创建的平台 iframe 验证；未登记窗口应被忽略。验证错误 origin、身份和非后代窗口无效；分别验证管理员、部署 base、IIFE 和 ESM。

实现职责：http.ts 与 http-sdk.ts 统一调用 router/toLogin.ts 导出的 requestLogin，由该方法判断 window.top，嵌入窗口发送 TO_LOGIN，顶层直接调用 router/toLogin；不增加 SDK 登录封装。TO_LOGIN 接收保留在现有场景消息模块，顶层场景实例在 onMessage 内验证并直接调用同一纯导航方法。
