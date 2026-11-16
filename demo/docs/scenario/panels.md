# 创建面板 · createIframe 等

**面板是平台提供的业务页面**，例如标签、属性或质检页面。场景通过 iframe 嵌入它，由平台页面负责展示、交互和校验，再通过消息和场景协作。创建 iframe 不会自动实现业务；页面地址、布局和业务参数由平台提供。

[接入测试工作台](./workbench.md#区域配置)展示 header、viewer、panels 组合及初始化/按钮两种创建方式；它复用本页 SDK，不直接导入业务组件。

具身智能面板的业务数据由面板自行 queryAnnotations 初始化，场景不发送 SCENARIO_DATA_INIT。标注与片段通过 PLATFORM_STATE_CHANGE 同步场景，全局标签仅在收集时返回；属性通过片段中继。详见[初始化契约](./workbench.md#初始化与消息闭环)，此规则不改变其他场景的初始化协议。

```js
const iframe = client.createIframe(panelUrl, {
  type: "label",
  container: panelContainer,
  title: "标签面板",
  className: "scene-panel",
});
client.removeIframe(iframe);
```

| 参数              | 说明                                                                        |
| ----------------- | --------------------------------------------------------------------------- |
| src               | 同源面板 URL，详见[平台面板地址与参数](./platform/development.md#panel-url) |
| options.type      | 必填；label / object / property / qc / qc-history / modal                   |
| options.container | 默认 document.body                                                          |
| options.title     | 默认使用 type                                                               |
| options.className | 可选，宿主提供样式                                                          |

返回 HTMLIFrameElement。身份类型不意味着每种类型已有独立页面。使用 removeIframe 同时注销登记与等待任务，不能只删除 DOM。

## 就绪与弹窗

load 不代表业务监听已注册。需要就绪通知时由双方约定消息并实现处理逻辑；LABEL_PANEL_READY、MODAL_READY 不由场景 SDK 自动处理，见[自定义业务](./events.md)。

```js
const modal = client.createModalIframe(modalUrl);
// 页面内容就绪后发送 MODAL_READY，宿主才揭示窗口。
// 关闭：client.removeIframe(modal)
```

公共弹窗覆盖宿主视口。质检与历史也可使用宿主弹层容器创建 qc 或 qc-history iframe。

离开场景调用 client.destroy()，清理所有面板、监听和未完成请求。
