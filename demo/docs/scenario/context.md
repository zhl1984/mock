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

删除、激活在内置回调之后也进入 onMessage，避免重复业务动作。响应平台激活时不要再次回发相同消息，避免循环。SDK 不缓存 PLATFORM_STATE_SYNC。
