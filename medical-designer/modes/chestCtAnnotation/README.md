# chestCtAnnotation Mode

顺昌 830 P0 · 胸部 CT 肺结节标注 Mode（基于 OHIF / fe-health）。

| 项 | 值 |
|---|---|
| package | `@ohif/mode-chest-ct-annotation` |
| routeName | `chest-ct` |
| displayName | 胸部CT肺结节标注 |
| 依赖 extension | `@ohif/extension-chest-ct-annotation` |

**不要**与 `thyroidAnnotation`（甲状腺超声）或 `usAnnotation`（胸膜 B-line）混用。本 Mode 面向 CT 序列与 Lung-RADS 结构化属性。

路由示例：`/chest-ct/...`；Query `mode=qc` 进入质检只读。

本地：`pnpm install` 后 `pnpm run dev`，WorkList 选择本 Mode，或直接打开带 mode 的路由。
