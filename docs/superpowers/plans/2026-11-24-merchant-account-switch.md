# 多商户账号切换实施计划

**目标：** 接入 Accounts.md 中的真实关联账号接口，头部使用用户资料 merchantName；切换成功回到 `/` 并完整重载。

**结构：** API 层转换分页账号为头部展示模型；弹窗管理搜索、分页、请求竞态和切换状态。后端负责 Cookie，重载后由既有守卫重新初始化用户、菜单及各业务 store。

**约束：** Vue Composition API、TypeScript、既有 Ant Design Vue；不新增依赖、不修改登录与商户管理接口。请求显式设置 redirectOnNotFound: false，HTTP 错误沿用全局提示。

## 实施步骤

- [x] 更新两份主布局需求，替换临时商户约定，明确字段与重载行为。
- [x] 添加 API 测试：分页关键词、展示模型转换、业务失败、空数据、切换成功 data=null。
- [x] 实现 header-merchant API 与用户资料 merchantName 字段，移除临时记录。
- [x] 弹窗打开加载第一页；搜索 trim 并重置第一页；采用请求序号避免旧响应覆盖新结果；关闭失效在途列表结果。
- [x] 当前账号按 userId 禁用；切换中禁用关闭、查询和其他切换；成功清除面包屑缓存，location.replace(location.origin)。
- [x] 添加关键交互回归测试：分页/搜索、请求竞态、防重复提交、失败保留页面、成功重载。
- [x] 运行相关测试、Prettier、ESLint、类型检查与构建；审查最终差异。
