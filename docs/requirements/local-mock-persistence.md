# UI 分支本地 Mock 数据规范

## 目标与场景

所有业务 API（包括登录、权限、上传、下载、检索和模型推理）直接调用 src/mock，不访问真实后端或 mock HTTP 服务。开发与构建部署执行同一种模式。

## 字段与展示内容

按模块维护明确业务类型，既有样例优先，ID 和关联关系保持兼容。分页集合初始数据超过默认一页，覆盖主要类型、枚举、长文本和可选空值。API 保持原公开参数和 Promise 返回类型。

## 数据归属与接口依赖

页面、store、composable 仅调用 src/api；API 调用 src/mock 的具名业务方法。样例放 src/mock 下按模块维护，迁移的旧 JSON 放 src/mock/fixtures。src/api/mock-storage 是兼容入口，委托 src/mock/shared/storage。

不使用 HTTP 拦截器、Axios 适配器、URL 分发表、真实请求开关或独立 mock 服务。src/mock 源码导入不算业务网络接口；Vite HMR、页面静态资源及 PRD 开发工具独立于业务 API。

## 交互与状态处理

修改只在当前页面会话有效；路由切换保留，刷新恢复内置样例，不同标签页隔离。禁止 localStorage、sessionStorage、IndexedDB 保存业务数据，取消旧文件服务及旧业务键迁移，包括历史标注暂存例外。登录会话标识和界面偏好独立保留。

所有保存等待 Promise 完成；返回与写入均深复制。空数组有效，缺失记录才使用种子，结构损坏报错，未知业务键拒绝读写。CAS 比较和写入之间不得 await，冲突返回 false。CRUD、列表、详情、关联选项须使用同一份业务状态。筛选排序发生在分页前，total 为筛选后的总量。

## 验收标准

开发与构建模式禁用 fetch、Axios 及浏览器业务持久化后，样例读取、保存、有效空集合、复制隔离、CAS 仍可用。重载模块恢复源码样例。浏览器遍历路由，业务网络接口请求为零，运行类型检查、相关测试及构建验证。

完整改造范围参见 docs/superpowers/specs/2026-11-27-ui-local-mock-design.md。

样例文件名只使用 ASCII 字母、数字、点、下划线和连字符，不把业务键的百分号编码直接作为 Vite 模块文件名。src/mock/fixtures/index.json 显式映射文件名与原业务键，避免开发服务器 URL 解码造成 404。
