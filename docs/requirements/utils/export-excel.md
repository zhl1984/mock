# Excel 导出组合入口

## 功能目标

提供 `exportTableExcel`，将一个或多个 DmTable 配置转换成 Sheet，生成同一个 XLSX 文件并触发浏览器下载；同时提供 `exportExcel` 直接消费 core Sheet 配置。

## 接口规则

```ts
await exportTableExcel({
  fileName: "任务导出",
  sheets: [{ sheetName: "任务", columns, tableData }],
});
```

- 缺少 `.xlsx` 后缀时自动补齐，已有后缀不重复添加。
- 多个 Sheet 按传入顺序转换和写入，Sheet 名校验由 core 负责。
- 入口不请求接口、不维护 loading、不弹消息；异常向页面传播，页面负责重试和提示。
- 生成完成后调用 `downloadBuffer`，使用 XLSX MIME；返回表示已触发浏览器下载，不表示磁盘保存完成。
- 依赖按调用链动态加载 ExcelJS，转换失败或生成失败时不触发下载。

## 验收标准

- 一个文件包含所有传入 Table Sheet，保留标题、值、格式化和合并结果。
- 文件名后缀规范化、MIME 正确，空文件名或空 Sheet 在下载前失败。
- 真实 XLSX 回读验证 Sheet 顺序和数据，不以 mock 调用代替文件验证。
