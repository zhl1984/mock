# 二进制文件通用下载

## 功能目标与使用场景

提供 `downloadBuffer(buffer, fileName, mimeType?)`，将 Excel core 或其他模块生成的二进制文件交给浏览器下载，不依赖 ExcelJS 或业务 API。

## 字段与接口依赖

- buffer：ArrayBuffer、Uint8Array<ArrayBuffer> 或 Blob；字节视图必须基于普通 ArrayBuffer，不支持 SharedArrayBuffer。仅下载当前视图范围，不包含底层缓冲区的其他字节；不为适配类型额外复制数据。
- fileName：非空文件名，保留传入名称，不自动补齐扩展名。
- mimeType：可选。缺省时保留 Blob 类型，其他二进制使用 application/octet-stream。
- 使用浏览器 Blob、Object URL 和链接下载，无新增依赖、后端接口或跨页面状态。

## 交互与状态处理

- 同步触发下载，返回 void；不表示磁盘保存已完成。
- 创建临时链接，下载触发后立即移除链接，60 秒后回收 URL，给浏览器留出读取时间。
- 触发下载失败时立即移除链接并回收 URL，原始异常继续抛出。
- 创建链接后再分配 URL，确保链接创建失败不会泄漏 URL；输入 Blob 的 MIME 无需变化时直接复用，避免重复包装。
- 延迟回收函数仅保留 URL，不保留原始 buffer、Blob 或 DOM。延迟不是下载完成通知：连续下载的 Blob 最长暂留 60 秒，后台页定时器可能延后；浏览器实际内存释放时间不由本方法保证。
- 空文件名在创建 URL 前拒绝；允许空文件。页面负责提示、loading 和防重复点击。
- 在 src/utils/index.ts 聚合到 AppUtils，函数级导出可从 src/utils/download.ts 引用。

## 验收标准

- 下载链接具有正确名称及 URL，临时链接不留在页面。
- Uint8Array 子视图仅写入指定字节；Blob 默认类型与显式 MIME 均保留。
- URL 不在触发下载后立即回收，到期回收且异常路径不泄漏资源。
- 单测验证上述行为，运行格式、ESLint 和类型检查；浏览器实际保存行为需人工验收。
