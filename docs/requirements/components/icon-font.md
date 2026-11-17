# IconFont 图标

## 功能目标与使用场景

复用本地 IconFont SVG 资源，为主题切换和表格过滤提供统一图标。

## 字段与展示内容

- `name` 支持 `filter`、`lightning`、`sun`、`moon`，对应资源中的 `dm-` 前缀符号，名称保留资源原始拼写和大小写。
- `size` 接受数字像素值或 CSS 尺寸字符串，默认 `1em`。

## 交互规则与状态处理

- 图标仅负责展示，交互由调用方承载；SVG 使用 `aria-hidden`。
- 颜色继承 `currentColor`，随调用方的激活状态和主题变化。

## 接口依赖

仅依赖本地 `src/assets/iconfont/iconfont.js`，不请求业务接口。

## 验收标准

- 全部四种名称均可通过明确类型传入并引用对应 SVG 符号。
- 表格过滤图标展示 `dm-filter`，筛选高亮及清空行为保持原生语义。
