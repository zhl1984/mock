# 接入 SDK

## 引入

正式发布地址对应构建输出 dist/sdk。以下两种方式任选其一，不要重复创建实例。

需要串联真实平台面板时，先阅读[跨场景接入测试工作台](./workbench.md)。其中提供主项目入口、布局配置与 scenario.js 场景接线示例；Viewer 交互逐步补充，真实面板仍通过正式 SDK createIframe 接入，测试代码不加入 SDK 发布包。

```html
<script src="/sdk/scenario-client.js"></script>
<script>
  const { ScenarioMessageClient } = window.ScenarioSDK;
</script>
```

```js
import { ScenarioMessageClient } from "/sdk/scenario-client.es.js";
```

## 接入关系

引入后先阅读[初始化](./context.md)，再[创建面板](./panels.md)。下面展示整体关系；LABEL_PANEL_READY 是自定义业务，开发方式见[自定义业务](./events.md)。

```js
const client = new ScenarioMessageClient({
  params: { taskId: "your-task-id", itemId: "your-item-id" },
  context: { theme: "light", locale: "zh-CN" },
  onMessage(message) {
    if (message.type === "LABEL_PANEL_READY") {
      // 绘制器适配由接入项目提供，始终读取当前最新快照。
      client.syncAnnotations({
        action: "sync",
        annotations: getCurrentAnnotations(),
      });
    }
  },
});
const iframe = client.createIframe(panelUrl, {
  type: "label",
  container: panelContainer,
  title: "标签面板",
});
// 关闭面板：client.removeIframe(iframe)
// 离开工作台：client.destroy()
```

panelUrl、容器与 getCurrentAnnotations 由业务提供。LABEL_PANEL_READY 是双方约定的业务事件，面板完成初始化与订阅后发送。iframe load 不代表业务就绪。

## 登录失效（TO_LOGIN）

IIFE 和 ESM 均内置 TO_LOGIN。顶层场景实例在 onMessage 内接收并调用 toLogin。详见[登录失效](./context.md#登录失效to_login)。
