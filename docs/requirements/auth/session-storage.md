# 会话存储需求

## 功能目标

使用服务端 HttpOnly Cookie 保存登录凭证，前端仅在 Pinia 内存中维护当前用户资料和会话状态。

## 使用场景

- 登录成功后，浏览器自动保存服务端设置的 Cookie。
- 页面刷新或重新打开应用时，通过用户信息接口重新确认会话并获取最新资料。
- 退出或会话失效时清理前端内存状态，Cookie 的删除由服务端接口负责。

## 交互规则

- Axios 实例必须启用 `withCredentials`，使跨域请求携带 Cookie。
- 用户信息接口使用 `{ code, message, data }` 统一响应结构，API 层负责解包 `data`，Store 和页面不得直接依赖响应信封。
- 用户资料使用后端返回的 `id`、账号、姓名、联系方式、角色、工作组、岗位描述和菜单树结构；工作组字段允许为空。
- 菜单树节点包含 `id`、`parentId`、`menuName`、`menuType`、`permissionKey` 和递归 `children`。
- 前端不得读取、写入或删除 Token 和用户资料 localStorage 项。
- 首次用户资料探测得到 401 时视为未登录，不显示重复的全局错误弹框。

## 验收标准

- 登录、刷新和路由守卫流程均使用 Cookie 会话。
- `src/stores/user.ts` 仅向 sessionStorage 写入固定登录来源标识，不缓存用户资料或凭据。
- 路由守卫仅根据内存中的 `MemberInfo` 是否存在判断登录状态；为空时先请求用户资料。
- 用户资料刷新后来自接口最新响应，而非历史缓存。
- user store 保存解包后的完整用户资料，不保存统一响应结构中的 `code` 和 `message`。

## 登录失效（TO_LOGIN）

平台 Axios（http.ts）或 SDK Fetch（http-sdk.ts）收到 HTTP 401 时，嵌入窗口直接向 window.top 发送 TO_LOGIN，顶层本地失效直接调用纯导航。请求始终 reject HTTP 401，包括导航失败或响应体不可读的情况。中间 iframe 不跳转，不通知 parent。

消息契约：{ channel: "scenario-annotation", protocolVersion: "1.0", type: "TO_LOGIN", target: "scenario", source: 平台身份或 "platform" }，无 payload，不传递登录地址或凭据。source 使用发送窗口 data-scenario-platform-type，未设置时使用 platform。

场景页面本身为顶层，TO_LOGIN 由 ScenarioMessageClient.onMessage 沿用现有同源、已登记窗口及 source 身份校验后调用 toLogin。跨源、非后代或身份不匹配的消息被忽略。通知不进入业务 onMessage，也不向其他平台中继，监听随场景实例创建和销毁，不额外注册全局监听器。

纯导航位于 src/router/toLogin.ts，不发送消息，不引入 Router、Vue 或 Pinia。读取顶层 sessionStorage 的 login-platform，2 跳 /admin/login，其他值跳 /login；保留构建 BASE_URL，默认无返回地址，仅显式传参时附加 redirect。已在登录页不重复跳转。IIFE 与 ESM 均支持。

验收：任一业务请求返回 401，确认只有 top 跳转且请求失败；使用场景客户端创建的平台 iframe 验证；未登记窗口应被忽略。验证错误 origin、身份和非后代窗口无效；分别验证管理员、部署 base、IIFE 和 ESM。

实现职责：http.ts 与 http-sdk.ts 统一调用 router/toLogin.ts 导出的 requestLogin，由该方法判断 window.top，嵌入窗口发送 TO_LOGIN，顶层直接调用 router/toLogin；不增加 SDK 登录封装。TO_LOGIN 接收保留在现有场景消息模块，顶层场景实例在 onMessage 内验证并直接调用同一纯导航方法。

# 登录来源与会话过期

- 获取用户资料成功后统一写入 sessionStorage 的 `login-platform`；初始化和 setUser 共用逻辑。
- 优先识别 `userType === "EXPERT_CLOUD"`，保存 `expert-cloud`；其他用户沿用商户管理员角色为 `2`（后台登录）、其他角色为 `1`（普通登录）的既有规则。
- 401 沿用统一 requestLogin/toLogin 入口，普通及后台入口保留部署路径；专家云复用 `VITE_EXPERT_CLOUD_URL` 并使用 `#/login`，不传递本平台 redirect。
- 开发专家云为 `http://zjy.dev.whdei.com:8190/#/login`，测试与生产暂使用 `http://zjy.test.whdei.com:8191/#/login`。
- 不保存 userInfo、凭据或任意跳转地址。未知或缺失来源回退普通登录；缺少专家云配置也回退普通登录。
- 清理内存会话时保留来源，供过期跳转使用；下个账号获取资料成功后覆盖。不改变权限或 Cookie 认证。
- 沿用并发跳转合并和 iframe 顶层通知机制；新标签页首次请求已过期且无来源缓存时回退普通登录。
- 验收覆盖三类来源、来源优先级、旧缓存、未知缓存及 iframe 行为。
