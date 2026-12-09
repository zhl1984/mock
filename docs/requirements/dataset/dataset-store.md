# 数据集 Store 需求

## 功能目标

提供全局共享的数据集及其导入摘要集合，首次使用时自动加载，数据变更后统一刷新，供列表状态组合、详情、下拉框和其他业务页面复用。

## 使用场景

- 业务组件首次获取数据集 Store 时自动触发查询。
- 多个组件等待同一次初始化请求，避免重复加载完整集合。
- 异步导入启动成功后刷新 Store，使所有使用方读取最新数据。

## 字段与展示内容

Store 中每条业务项包含后端分页项的 `dataset` 和可空 `importRecord`。`importRecord` 保留导入状态、阶段以及 `uploadMode`、`uploadStatus`、`uploadExpiresAt`、`canResume`、`canStart` 上传摘要字段。

- `id: number`
- `name: string`
- `dataType: string`
- `status: "SUCCESS" | "FAILED" | null`
- `itemCount: number`
- `projectReferenceCount: number`
- `description: string | null`
- `isDeleted: boolean`
- `createdAt: string | null`
- `updatedAt: string | null`

Store 不保存后端页码、页大小或总数。

## 交互规则

- Store 默认数据为空数组，首次实例化时自动初始化。
- 只有 `status === "initialized"` 时，业务组件才可以认为完整集合已经加载成功。
- 同时发生多个首次加载请求时复用同一个 Promise。
- API 层使用 `pageNo: 1` 和 `pageSize: 10000` 单次查询，并将分页项转换为业务列表项。
- 查询成功后使用 `datasets.value = result` 整体替换集合，不执行原地增删或排序。
- API 返回 `hasRunningImport: true` 或 `hasPendingVectorProcessing: true` 时，Store 在 30 秒后自动强制刷新，以更新导入状态和向量生成进度。
- 自动刷新执行前若外部调用 `initialize()` 或 `refresh()`，立即取消定时器并执行刷新；已有请求进行中时仍复用该请求。
- 刷新结果中任一标记仍为 `true` 时重新计时；两个标记均为 `false` 或请求失败时停止自动刷新。缺省标记按 `false` 处理。
- 异步导入启动成功后调用 `refresh()` 获取最新完整集合。

## 状态处理

- `uninitialized`：尚未完成初始化，或最近一次请求失败。
- `loading`：正在请求完整数据集集合。
- `initialized`：已成功获取完整数据集集合。
- 请求失败时恢复为 `uninitialized` 并继续向调用方抛出错误，下一次允许重试。

## 接口依赖

- Store 只调用 `getDatasetListApi()`，并消费其 `{ list, hasRunningImport, hasPendingVectorProcessing }` 返回结果。
- API 层负责统一响应解包、后端分页参数和 `list[].dataset` 转换。
- 创建导入、浏览器直传和启动导入不属于 Store 职责。
- 单次大分页策略依赖后端当前只校验 `pageSize > 0`；后端增加上限时应只调整 API 层实现。

## 验收标准

- 首次实例化自动发起一次真实查询，默认列表为空数组。
- 并发初始化复用请求，成功后状态为 `initialized`。
- Store 暴露的集合包含数据集与可空导入摘要，不包含分页包装。
- 查询失败后状态回到 `uninitialized`，后续调用可以重试。
- `refresh()` 重新加载并整体替换完整集合。
- 格式检查、ESLint、TypeScript 检查、相关测试和生产构建通过。
