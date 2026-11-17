# 会话存储需求

## 功能目标

使用服务端 HttpOnly Cookie 保存登录凭证，前端仅在 Pinia 内存中维护当前用户资料和会话状态。

开发预览提供一个严格受限的例外：仅当小写 `admin` 登录因后端角色缺失返回 `AuthApiError` 业务码 `110004` 时，使用当前标签页范围内的会话标记恢复本地设计管理员。该标记不是登录凭证，生产环境不得使用。

## 使用场景

- 登录成功后，浏览器自动保存服务端设置的 Cookie。
- 页面刷新或重新打开应用时，通过用户信息接口重新确认会话并获取最新资料。
- 退出或会话失效时清理前端内存状态，Cookie 的删除由服务端接口负责。

## 交互规则

- Axios 实例必须启用 `withCredentials`，使跨域请求携带 Cookie。
- 用户信息接口使用 `{ code, message, data }` 统一响应结构，API 层负责解包 `data`，Store 和页面不得直接依赖响应信封。
- 用户资料使用后端返回的 `id`、账号、姓名、联系方式、角色、工作组、岗位描述和菜单树结构；工作组字段允许为空。
- 菜单树节点包含 `id`、`parentId`、`menuName`、`menuType`、`permissionKey` 和递归 `children`。
- 检索服务配置在远端保持仅R0可见、可操作；仅本地开发模式兼容服务端原始system-management、operations-management、merchant-management、search-settings运维授权，不依据设计菜单补齐后的分组推断管理员身份。菜单、页面及Mock保存均区分开发与远端构建。
- 前端不得读取、写入或删除 Token 和用户资料 localStorage 项。
- 本地设计管理员仅允许在 `sessionStorage` 写入 `local-design-admin-session=1`；不得写入账号、密码、用户资料、Token 或 `login-platform`，也不得写入 localStorage。
- 开发环境刷新时可根据该标记恢复本地设计管理员且不请求用户信息接口；清理会话时必须删除该标记。
- 生产环境必须忽略该标记并通过用户信息接口确认服务端 Cookie 会话。
- 首次用户资料探测得到 401 时视为未登录，不显示重复的全局错误弹框。

## 验收标准

- 登录、刷新和路由守卫流程均使用 Cookie 会话。
- 除开发预览的 `local-design-admin-session` 标记和既有登录入口平台选择外，`src/stores/user.ts` 不使用 Web Storage 保存会话状态；本地设计管理员流程不得写入平台选择。
- 路由守卫仅根据内存中的 `MemberInfo` 是否存在判断登录状态；为空时先请求用户资料。
- 用户资料刷新后来自接口最新响应，而非历史缓存。
- user store 保存解包后的完整用户资料，不保存统一响应结构中的 `code` 和 `message`。
- 本地设计管理员仅在开发环境、精确账号与精确 `AuthApiError` 业务码同时满足时创建；任一条件不满足均不得放行。
