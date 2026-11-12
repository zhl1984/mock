# 原生 Message 浮层

平台通过 `openMessage` 请求场景 SDK 在 body 下显示原生浮层，不加载新 iframe。实现位于根目录 `ui/message`，通过 Shadow DOM 隔离场景 CSS，视觉参考 Ant Design Vue。message、popover、confirm 使用同一底座，默认居中、无遮罩。

## 面板调用

管理器已注入能力，layout 不需要自行创建客户端：

```ts
const props = defineProps<ScenarioLayoutMessageProps>();
const handle = props.openMessage?.({
  kind: "confirm",
  props: {
    title: "删除片段",
    content: "确认删除当前片段？",
    danger: true,
  },
  style: { width: "360px", top: "40%" },
  on: {
    confirm: async () => {
      await removeCurrentSegment();
      // 成功关闭，返回 false 或抛错保留并恢复操作。
    },
    error: (cause) => console.error(cause),
  },
});
handle?.update({ content: "更新后的正文" });
onBeforeUnmount(() => handle?.close());
```

独立 SDK 使用 `platformClient.openMessage(options)`。回调只存在于平台本地，不跨窗口传递函数。confirm 有取消、确认按钮，其他类型无按钮；message 默认三秒关闭，其他默认不自动关闭，duration=0 关闭自动消失。异步确认期间按钮禁用，失败可重试。

## 样式与边界

取消直接关闭，不显示 loading；只有确认操作等待异步业务结果并显示 loading。

宿主容器 fixed + inset:0，不拦截背景操作；内容默认 top/left:50% + translate(-50%,-50%)。动画位于内部层，不覆盖定位 transform。style 支持 top、left、right、bottom、width、maxWidth、minWidth、transform、color、backgroundColor、borderRadius，值使用 CSS 字符串，不支持 HTML、URL 或任意 CSS 文本。微调 top/left 时仍以浮层中心定位。

浮层跟随场景主题和 locale，按钮默认支持中文与英文；其他语言可显式传入 okText/cancelText。每个平台一个浮层，全场景最多八个。Escape 或场景内外部点击关闭非 loading 浮层；其他 iframe 内点击不会冒泡到场景。来源移除及场景销毁立即回收；一般关闭有退出动画。

## 内置消息协议

| 事件           | target                 | payload                                                                |
| -------------- | ---------------------- | ---------------------------------------------------------------------- |
| MESSAGE_OPEN   | scenario               | `{ id, kind, props, style?, duration? }`                               |
| MESSAGE_UPDATE | scenario               | `{ id, props?, busy? }`                                                |
| MESSAGE_CLOSE  | scenario               | `{ id }`                                                               |
| MESSAGE_EVENT  | 原平台身份，定向原窗口 | `{ id, action }`，action 为 opened / confirm / cancel / closed / error |

场景只接受已登记、同源且身份匹配的平台，修改与关闭还需匹配原窗口所有权。ui 不依赖通信协议，也不加入数据收集。平台十秒未收到 opened 时报告 error 并释放请求。

## 验证与构建

在[新开发面板验证](./validation.md)初始化动作属性面板后点击删除，应直接出现居中确认框，无新增 iframe；取消不删，确认仅发送一次 PLATFORM_PROPERTY_DELETE。两个 property 面板分别打开时结果不能串线。验证深浅主题、长正文、失败重试、关闭后迟到回调和来源移除。

SDK 源码修改后在根目录运行 `node demo/scripts/prepare-sdk.mjs` 更新 Demo 实际加载的产物，然后刷新 Demo。平台 Vue 文件继续使用开发服务热更新。
