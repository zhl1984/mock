# 初始化 · ScenarioMessageClient 等

构造时立即注册监听，无需 init()。一个工作台维护一个实例，卸载时销毁。

| 选项                | 默认值   | 用途                                   |
| ------------------- | -------- | -------------------------------------- |
| params              | 当前 URL | taskId、itemId、mode；显式配置覆盖 URL |
| log                 | true     | 日志，不控制请求发送                   |
| context.theme       | light    | light / dark                           |
| context.locale      | zh-CN    | 平台支持的语言标识                     |
| onAnnotationsRemove | 未设置   | annotationIds 数组，更新本地数据与绘制 |
| onAnnotationActive  | 未设置   | annotationId，定位、高亮或清空         |
| onMessage           | 未设置   | 完整业务消息                           |

```js
// 一个工作台维护一个实例，参数由接入项目提供。
const client = new ScenarioMessageClient({
  params: { taskId, itemId, mode: "annotate" },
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

创建 iframe 时仅通过 URL 补齐缺失主题与语言，显式 URL 值优先；后续变化广播给登记面板。

## 平台面板深色外观

平台 `scenario-iframe` 面板在 `dark` 下采用深蓝灰配色：页面及面板 `#0B1220`、输入控件 `#0F1726`、普通对象卡片及浮层 `#111C2D`、选中项 `#102340`。控件边框为 `#2A405D`，分隔线为 `#20314A`。该配色仅作用于平台场景 iframe，浅色主题、管理页面和宿主自身主题不变；modal iframe 的文档背景仍透明。

接入和消息契约不变：初次打开在 URL 传入 `theme=dark`，运行期间使用上例中的 `client.setContext({ theme: "dark", locale: "zh-CN" })` 或 `client.setTheme("dark")`。在面板联调示例中切换主题，检查对象列表、属性输入框和下拉浮层同步变色，再切回 `light` 检查原浅色外观。

## 回调处理

删除、激活在内置回调之后也进入 onMessage，避免重复业务动作。响应平台激活时不要再次回发相同消息，避免循环。SDK 不缓存 PLATFORM_STATE_SYNC。
