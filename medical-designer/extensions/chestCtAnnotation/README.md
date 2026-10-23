# chestCtAnnotation Extension

右侧「肺结节属性」面板：密度 / 肺叶 / Lung-RADS 等结构化字段。

## 交互（对齐 8089）

1. **+ 肺结节 / + 淋巴结**：先建对象，激活矩形
2. 画框 → 涂 mask → 测径（自动归入当前结节）
3. 对象列表看齐套；可 **删除当前结节**
4. 空壳阶段填的属性会保留，绑几何后合并
5. 分割涂色自动记 `hasMask`
6. Mode 进出清空幽灵壳

## 跨层

| 几何 | 做法 |
|------|------|
| **mask** | 顶栏「画刷」后滚轮切层续涂（建议 ≥3 层） |
| **画框 / 双向测量** | 选中后点「复制到上一层 / 下一层」（右侧面板或顶栏「复制上 / 复制下」） |

右侧**层进度条**上的琥珀色短横 = 该层已有标注（框 / 径 / mask）；悬停看层号，点击即可跳转。

| 项 | 值 |
|---|---|
| package | `@ohif/extension-chest-ct-annotation` |
| 命令 | `createChestCtNoduleObject` / `deleteChestCtNoduleObject` / `setActiveChestCtNodule` / `bindToChestCtNoduleObject` / `resetChestCtNoduleStore` / `startChestCtMaskBrush` / `startChestCtMaskEraser` / `copyChestCtMeasurementAdjacent` |
