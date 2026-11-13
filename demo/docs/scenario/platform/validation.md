<script setup>
import PanelValidation from '../examples/PanelValidation.vue'
</script>

# 新开发面板验证

表单草稿使用 sessionStorage 保存在当前标签页，刷新或站内返回后恢复事件配置、面板列表与地址、标注列表及编辑草稿。恢复后需手动加载面板和发送事件，不恢复运行中的请求、iframe 或日志；关闭标签页后按浏览器会话规则清理。

输入真实面板地址，点击“加载面板”，即可通过真实 Scenario SDK 验证消息接收、发送、中继和数据收集。额外面板可配置不同或相同的 platform；platform 对应 `createIframe` 的 `options.type`，业务场景与 layout 仍通过 URL 参数指定。

当前 SDK 仅支持同源通信。本地开发时，平台和 demo 分别按原来的 `yarn dev` 启动（平台 3000、demo 5080）。面板 URL 的 `/scenario-iframe/` 前缀已固定，只需填写 `embodied/1172/13572?layoutId=...` 等路径后缀，demo 会拼接同源地址并代理到 `http://localhost:3000`；无需填写域名、端口或固定前缀。修改 demo 配置后请重启 demo。

需要登录时请先在 `http://localhost:5080/login` 完成真实平台登录。面板的 API 请求经 3000 平台原有代理处理，不绕过鉴权；平台代码和热更新继续由原服务提供，demo 的资源与热更新保持独立。URL 中应提供实际任务、样本等参数；宿主客户端的默认任务为 `demo-task / demo-item`。此代理仅用于 localhost 本地开发，静态部署不提供代理。

页面加载完成不代表业务就绪，请观察面板自己发出的 ready 事件。`CUSTOM_EVENT` 支持改名及编辑 JSON；`COLLECT_DATA` 支持自定义 `purpose` 并执行完整握手，结果仅供检查，不会自动保存。收集期间禁用面板变更，替换、移除和离页会清理旧窗口与等待任务。

“场景通信事件”提供场景侧 Demo 的通用操作：主题切换、新建标注、全量同步、标注选中/显隐/编辑/删除，以及暂存、提交、质检收集。标注操作使用真实 `syncAnnotations`，携带动作及最新完整快照；平台发回的激活和删除也会更新列表。编辑确认前不发送，删除需确认。

“通过质检 / 驳回质检”仅展示审核接口参数，不执行真实写入；“质检面板 / 质检历史”增加对应通信身份的卡片，填写开发 URL 并加载后即可联调。下方仍可直接编辑通用事件和自定义事件的 JSON，验证额外载荷。

普通事件通过 SDK 补齐场景协议。回复请求时选择“回复请求”，填写 payload JSON 后发送，例如 CURRENT_TIME 回复 `{"time":123.45}`；回复自动关联原 receiptId 并定向原窗口，直接发送同名事件无法完成原请求。请求不写入会话缓存。

## 具身智能标注对象

新增 label 验证面板，地址填写 `embodied/实际任务ID/实际样本ID?layoutId=annotation-objects-panel`。就绪后以自定义事件发送 FRAME 初始化和当前片段 state，再发送全帧 ANNOTATIONS_SYNC。载荷可直接参考[标注对象完整示例](./annotation-objects.md)，替换实际标签及属性 ID。

卡片范围按 `_meta.time` 判断，名称与关联校验使用全样本对象。验证页记录绘图工具/文案更新事件，不代替真实场景绘图；删除后需要场景下发新快照才能移除卡片。不要使用本站简化画布对象替代该面板要求的接口对象结构。

<ClientOnly><PanelValidation /></ClientOnly>
