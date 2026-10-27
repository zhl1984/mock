# 通用埋点与心跳

## 功能目标与使用场景

提供平台和外部 SDK 共用的手动事件记录能力，以及内部创建 Tracking 的独立 Heartbeat 类。Heartbeat 构造函数仅接收可选的心跳配置，无需传入 Tracking 实例。只关注事件，不采集用户、路由等上下文；认证由浏览器 Cookie 和请求层处理。不自动采集点击或路由。

## 字段与展示内容

通用事件包含 eventType、eventKey、properties、pagePath。record(eventType, eventKey, properties = {}, pagePath = location.href)，pagePath 默认在每次记录时读取当前窗口完整地址（含 query、hash），可显式覆盖。前端不生成 occurredAt，由后端记录时间。Heartbeat 固定使用 heartbeat 分类，将 ENTER/TICK/LEAVE 写入 properties.action，并覆盖调用方同名参数；活动 ID 仅内部使用，不上报计时数据。Tracking 不解释分类或心跳字段，Tracking 只按 eventType 的接口映射分发。活动 ID 关联同一次计时，累计时长不按心跳次数计算。没有用户界面。

## 交互规则

- Tracking.record(eventType, eventKey, properties, pagePath) 返回 void；发送失败输出 console.error，不保存错误状态，不阻塞业务、不重试、不等待业务码。
- Heartbeat.start(eventKey, properties, pagePath = location.href) 返回具有 id、end() 的活动句柄；end(id) 支持按 ID 结束，同名活动独立计时。周期心跳为内部行为，不对外提供 update。
- Heartbeat 默认 intervalMs=60000、reportOnStart=true、reportOnEnd=true、reportOnDestroy=true；pause 发送 LEAVE，resume 发送 ENTER，重复调用幂等；可见性配置仅属于 ActivitySession。
- 配置在构造时确定；间隔必须是有限正数，且不超过浏览器定时器上限 2147483647。
- 隐藏时按配置分别暂停计时和周期发送，初始隐藏同样适用；Heartbeat 暂停会结束当前有效段，恢复会开启新段，不补发历史心跳。
- 使用 performance.now() 累计时长，事件参数在活动创建时做 JSON 快照。
- end 幂等；destroy 幂等且移除监听、清理所有活动和计时器。销毁后 start 抛出明确错误。

## 状态处理

活动 ID 使用公共 generateId 工具，优先原生 crypto.randomUUID，不可用或调用失败时使用 Math.random().toString(16).slice(2)。不再由心跳引入 uuid 包；SDK 直接引用纯工具模块，common.ts 对应用暴露同一实现。

每条心跳独立包含活动标识和累计时长，不承诺生命周期完整送达。不监听页面关闭并保证补发；宿主负责主动 destroy。无 document 时不注册可见性监听。

## 接口依赖

config.ts 只定义 recordEvent、recordHeartbeat 两个独立接口及各自协议，不读取 eventType 或判断调用方；Tracking 维护类型到 Service 方法的路由。默认 heartbeat 对应 recordHeartbeat，其余类型使用 recordEvent，映射在 Tracking 内固定维护，不允许动态传入。Tracking 无构造参数，直接导入 HTTP Service，并在内部组合 Beacon 优先策略。SDK 构建将该 HTTP 模块精确替换为 SDK 实现，避免带入平台依赖。beacon.ts、http.ts、sdk.ts 分别只导出对应传输的接口实现，不做通道选择。src/utils/tracking/service.ts 提供 preferBeacon(beacon, fallback)，两个服务由调用方注入，工具层不依赖具体 API。平台 API index.ts 只转导出 HTTP；独立 SDK 发布入口使用工具层装配 Beacon 优先服务。支持 sendBeacon 就只使用 Beacon，拒收或异常不切换；仅 API 不存在时使用 fallback。认证沿用 Cookie，跨域接收端需支持 CORS 和 Cookie 策略。

默认映射将 heartbeat 交给计时接口，其他类型交给通用接口；通用接口仅 console.log，通用接口尚未设计。心跳从活动 properties 读取 taskId、itemId（正安全整数），请求 /dashboard/work-session/heartbeat，JSON body 为 { taskId, itemId, clientId, requestSeq, action }。start 映射 ENTER、heartbeat 映射 TICK、end 映射 LEAVE，clientId 直接使用 generateId() 生成，每个 ENTER 到 LEAVE 段保持一致，暂停恢复后生成新值；requestSeq 在 ENTER 时为 0，TICK、LEAVE 依次递增。目标参数在活动开始时快照，同一个 Service 可以处理不同目标，不自动接入业务页面。
平台降级请求使用 skipError、redirectOnNotFound:false、autoCancel:false 和本请求 validateStatus，以避免埋点 HTTP 状态触发全局登录/错误/404 行为。忽略响应体，不将其当成已确认写入。网络错误输出到控制台。SDK 不引入平台 UI、Router、Store。

## 验收标准

- 支持 Beacon 时不调用 HTTP，拒收时也不降级；不支持时仅调用对应 HTTP。
- 同步异常与 Promise rejection 不逃逸到业务；异常仅输出控制台，不保存或暴露错误状态。
- 测试覆盖隐藏暂停、恢复、配置组合、初始隐藏、并行活动、重复结束、销毁及实际时间差计时。
- Tracking 是独立通用功能，不属于跨场景通讯；不得由 ScenarioSDK 导出。独立 SDK 入口 src/sdk/tracking.ts，统一构建配置 vite.sdk.config.ts，通过 `vite build --config vite.sdk.config.ts --mode tracking` 选择 Tracking，通过 `--mode scenario` 选择 ScenarioSDK。执行 yarn build:sdk 会依次构建两者，输出到 dist/sdk，分别生成 tracking.js/tracking.es.js 与 scenario-client.js/scenario-client.es.js。
- 无新增依赖；运行格式化、ESLint、类型检查、相关测试和构建。

## 使用示例

```ts
import { Tracking, Heartbeat } from "@/utils/tracking";

const tracking = new Tracking();
tracking.record("action", "annotation.saved", { itemId: 1 });
const heartbeat = new Heartbeat({ intervalMs: 15000 });
const activity = heartbeat.start("annotation.working", {
  taskId: 12,
  itemId: 1,
});
activity.end();
heartbeat.destroy();
```

SDK 从独立 TrackingSDK 获取 Tracking、Heartbeat、service 等导出，或从 /sdk/tracking.es.js 导入。不得依赖或加载场景通讯 SDK。切换样本时结束旧活动，以新目标参数开始新活动；无需重新创建 Service。页面尚未自动接入，宿主按实际业务调用 start/end/destroy。Tracking 不接受 Service 或路由配置；计时和可见性配置归 Heartbeat。

## 独立展示计时工具

ActivityTimer 可独立用于界面时间展示，不依赖 Tracking、Vue 或 API。new ActivityTimer(options) 默认暂停，resume 开始或继续，pause 结算并停止刷新，destroy 释放资源且不可恢复。elapsed() 返回累计毫秒，seconds 返回向下取整的秒数，formatted 返回格式化文本。

配置 intervalMs 默认 1000 毫秒，为不超过 2147483647 的有限正数；format(seconds) 默认输出 HH:mm:ss，小时可超过 24；onTick({ seconds, formatted }) 供页面更新状态。仅有 onTick 时创建定时器，首次刷新在 resume 后一个间隔执行。暂停和销毁结算值可通过 getter 读取，不额外触发回调。

调度使用递归 setTimeout，按预期触发时间校正回调执行耗时；延迟后跳过错过的节点、不补发。统计始终依据 performance.now 实际时差，后台限频只影响展示刷新时间，不影响读取累计时长。工具本身不监听可见性，由页面或 Heartbeat 决定暂停策略。为兼容现有心跳内部调用，仍支持布尔参数控制初始运行状态。

验收覆盖回调耗时校正、长时间阻塞、暂停恢复、无订阅不创建定时器、销毁清理、自定义间隔和格式、超过 24 小时的时长。

Heartbeat 的活动保存开始时的 eventKey、properties 和 pagePath 快照，所有阶段均使用同一归属页面。Heartbeat 以递归 timeout 独立校正发送漂移，不引用 ActivityTimer 或 document；pause 发送 LEAVE，resume 发送 ENTER 并重新开始周期。ActivitySession 组合 ActivityTimer 和 Heartbeat，并负责页面可见性。接口路径及 action 转换继续由 API 层独立处理。

## 活动会话协调器

ActivitySession({ activities, pauseWhenHidden = true }) 是通用生命周期协调器，不创建 Timer 或 Heartbeat，不代理秒数和展示文本。activities 中的每个对象必须提供同步 start、pause、resume、destroy 方法；初始化完整校验，缺少时抛出包含 activities 索引和方法名的 TypeError，未通过前不调用业务方法。业务参数及结束动作由外部适配器闭包保存。

会话提供 start()、pause()、resume()、destroy()；只能启动一次，销毁幂等。每个对象可设置 pauseWhenHidden 覆盖默认策略。初始隐藏时先 start 再应用暂停策略，页面恢复可见不解除手动暂停。只在暂停状态变化时调用 pause/resume。启动失败清理全部对象；销毁某个对象失败仍继续清理其他对象，并以普通 Error 报告，并在 errors 属性保留全部原始异常。无 document 时不监听可见性。

计时适配器把 start 映射为 timer.resume，展示数据直接读取 timer；心跳适配器在 start 闭包中保存参数和活动句柄，在 destroy 中自行决定是否 activity.end()，再 heartbeat.destroy()。完整组合代码见 TrackingDemo.html 的 Session 区域。

## 手动验证示例

src/utils/tracking/TrackingDemo.html 是独立开发示例，不是业务页面，不加入菜单或路由。先执行 yarn build:sdk，再 yarn dev，访问 /src/utils/tracking/TrackingDemo.html；页面可加载 /sdk/ 下部署的 ES 模块（/sdk/tracking.es.js）或 IIFE 产物（/sdk/tracking.js），展示两种接入方式。示例代码使用 TrackingSDK 全局导出或 ES 模块导出。

示例包含普通事件类型、key、附带 JSON 和页面地址输入；心跳任务/样本 ID、间隔、开始、暂停、恢复和结束；计时刷新间隔、格式选择、暂停恢复及销毁。操作区展示可复制的对应代码，保留必要错误提示和最终计时读数，不展示操作日志。普通事件在控制台验证，心跳请求通过 Network 验证 action，不模拟后端成功。SDK 加载失败、非法 JSON 和 ID、重复心跳开始均提供提示；页面退出时清理任务。真实接口请求仅在手动开始心跳或明确记录相应事件类型时触发。

示例页另提供独立 ActivitySession 区域：配置任务/样本、心跳和展示间隔、自定义格式、两项隐藏策略，支持开始、手动暂停恢复、结束与销毁，展示累计秒数、格式化时间和当前操作状态，以及完整可复制代码。切换浏览器标签页验证隐藏策略，禁止重复开始；结束/销毁后新建会话，页面退出清理资源，不增加操作日志。
