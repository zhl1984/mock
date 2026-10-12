# SALT 自主学习星云图交接说明

## 启动与访问

使用仓库 package.json 指定的 Yarn 4.16.0，从仓库根目录执行：

```sh
corepack yarn install --immutable
corepack yarn dev --host 127.0.0.1 --port 5174 --strictPort --open false
```

访问 http://127.0.0.1:5174/salt-visualization 。这是独立公开的本地 Mock 原型，不依赖登录或后端。生产接入时需根据平台要求补充接口、鉴权和真实数据处理。

SALT 复用仓库已有 Vue 3、Ant Design Vue、Canvas 等依赖，无新增依赖；package.json 与 yarn.lock 已包含在分支基线中。

## 开发指导

接手开发请阅读 [开发指导文档](DEVELOPMENT.md)，包含架构、数据与统计口径、真实接口接入步骤、已知限制和回归清单。

## 当前功能

- 固定种子生成 3000 个样本、5 类空间分布，R0–R5 累计选样数为 4/24/44/64/84/104；颜色按首次选样轮次区分。
- 六维标签：天气、时间段、道路类型、光线条件、车辆密度、交通事故（无/轻微/一般/重大/特大）。同维 OR、跨维 AND，分面统计忽略自身筛选。
- 默认深色；覆盖圆、覆盖区域、簇标签默认开启。支持相机缩放、拖动、重置、全屏及浅色切换。
- 自动逐轮回放，选样点按覆盖半径呼吸；当前轮次节点呼吸，下一轮连线显示训练流光。减少动画时使用静态效果。
- 样本列表和样本分布采用上拉抽屉，与设置面板互斥。列表支持表格/卡片及每页20条分页；卡片每行六张、标签三列。
- 分布首排天气/车辆密度/交通事故环形图，次排时间段/道路类型/光线条件横条图；窄视口自适应换行。
- 点选样本显示右侧详情，包含模拟缩略图、描述、标签和选样信息；不会自动打开样本列表。

## 代码入口

- index.vue：页面布局、工具与面板编排。
- model.ts：Mock样本、标签与轮次快照；thumbnail.ts：本地生成的SVG缩略图。
- useVisualization.ts：筛选、回放、选样查看和分页状态。
- selectors.ts、geometry.ts：分面统计、覆盖判定和真实圆并集边界。
- rendering.ts、motion.ts、components/EmbeddingCanvas.vue：Canvas绘制、插值动画和相机交互。
- components/：列表、详情、分布卡片与轮次轴。
- ../../locales/messages/salt.ts：页面文案；路由位于 src/router/index.ts。
- requirements.md：页面需求与历次确认记录，后续修订优先看日期最新条目。

## 验证命令

```sh
corepack yarn exec vitest run src/views/salt-visualization
corepack yarn build
```

## 落地边界

样本、缩略图、交通事故比例、选样理由及训练动效均为本地模拟，不代表真实算法输出或训练任务。刷新重置界面状态，未实现后端保存。接入实际数据时应保留样本ID、坐标、标签、逐轮新增与累计选样、覆盖圆等模型契约，重新评估实际数据规模的渲染性能。

测试基于开发机浏览器，移动端和真实接口未验收；构建成功不等同于生产验收。完整历史测试记录保留在DEI工程根目录doc/DEI-SALT-V1.0-TRD.md，不属于前端仓库。
