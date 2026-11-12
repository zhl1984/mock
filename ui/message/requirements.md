# 原生局部浮层

## 目标与使用场景

平台 iframe 通过场景通信打开宿主 body 下的原生浮层，避免加载额外 iframe。根目录 ui 仅承载当前所需实现，不增加组件库构建、发布或框架依赖。

## 展示与交互

message、popover、confirm 共用 Shadow DOM 底座，视觉参考 Ant Design Vue。默认居中，无遮罩；调用方 style 应用到定位层，内部动画不覆盖定位 transform。正文使用纯文本。message 默认 3000ms 自动关闭，其他类型不自动关闭；confirm 默认展示取消和确认按钮，危险操作使用危险色。提供标题、正文、按钮文案、duration、style 和本地回调。

## 状态与边界

取消直接通知并关闭，不进入 busy、不展示确认按钮 loading。只有确认操作进入异步等待；取消与确认共用操作入口时仍须区分状态。

确认进入 loading，成功关闭，false 或异常保留并恢复操作。关闭、取消、Escape 只通知一次；异步结果晚于关闭时忽略。动画尊重减少动态效果偏好。每个平台一个实例、场景最多八个；来源卸载、移除或场景销毁时清理。支持主题与语言上下文，独立于框架及宿主 CSS。样式仅允许定位、大小、颜色等展示字段，不接受 HTML、URL 或任意样式文本。

## 通信依赖

MESSAGE_OPEN/UPDATE/CLOSE：平台到场景。MESSAGE_EVENT：场景定向回到来源窗口，action 为 opened、confirm、cancel、closed、error。回调仅保留在平台，通信 ID 不替代 origin、source 及所有权校验。ui 不依赖通信协议、Vue、API 或业务模型。

## 验收

不创建 iframe；标准字号、长文本换行、深浅主题和进入退出动画正常。两块同类型面板不会串回调；异步确认防重复且失败可重试；关闭清理节点、计时器、监听器；属性面板删除仍有片段修订保护。
