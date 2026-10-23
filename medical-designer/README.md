# ohif-chest-ct — 顺昌胸部 CT 肺结节标注工作台

基于 **OHIF Viewer v3 + Cornerstone3D** 的自定义标注工作台 demo，为顺昌胸部 CT 肺结节标注项目开发。

本仓库为**完整可构建工程**（OHIF v3.13.0-beta.134 monorepo），核心自定义代码在 `extensions/chestCtAnnotation` 与 `modes/chestCtAnnotation`；同时保留 2026-08-13 构建产物 tar 包与部署脚本。

## 线上演示

| 项 | 地址 |
|---|---|
| 检查列表（入口） | http://112.124.57.152:8999/ |
| 标注工作台 | `http://112.124.57.152:8999/chest-ct?StudyInstanceUIDs=<检查UID>` |
| 部署服务器 | 阿里云 112.124.57.152（SSH 端口 252），站点目录 `/var/www/ohif-chest-ct`，nginx 静态服务（8999） |

> 注意：该部署为演示用途，**无登录鉴权**，请勿在其中放置真实患者敏感数据的长期副本。

## 架构

纯前端项目（React SPA 静态站点），无业务后端。影像数据由浏览器直接通过 DICOMweb（QIDO/WADO-RS）从外部数据源拉取：

- 默认数据源（线上当前配置）：`http://sc.test.whdei.com:8191/dcm4chee-arc/aets/DCM4CHEE/rs` —— 顺昌测试环境 DCM4CHEE
- 备用数据源：OHIF 官方 AWS S3 示例数据（CloudFront）

标注产物（结构化 JSON 导出）在浏览器端生成下载，不回传存储。

## 目录结构

```
├── extensions/chestCtAnnotation/     # ★ 核心自定义扩展
│   └── src/
│       ├── index.ts                  # 扩展定义入口
│       ├── getCommandsModule.ts      # 命令模块（含掩膜体积/CT值统计 computeMaskStats）
│       ├── getPanelModule.tsx        # 面板模块注册
│       ├── panels/
│       │   ├── ChestCtAttrsPanel.tsx # 结节属性面板（React）
│       │   └── chestCtSchema.ts      # 属性字段 schema（P04 体积 / P05 均值HU / P06 最大HU 等）
│       └── utils/
│           ├── activeNoduleStore.ts  # 当前激活结节的存储
│           ├── exportPackage.ts      # 结构化 JSON 导出（含 spacing 字段）
│           ├── installAutoBind.ts    # 属性自动绑定安装
│           ├── installMaskAutoSync.ts# 掩膜自动同步
│           ├── maskStats.ts          # 掩膜统计实现（体积/CT值）
│           ├── copyMeasurementToAdjacentSlice.ts # 测量复制到相邻层
│           └── noduleObject.ts       # 结节对象模型
├── modes/chestCtAnnotation/          # ★ 自定义模式
│   └── src/
│       ├── index.tsx                 # 模式定义（/chest-ct 路由）
│       └── toolbarButtons.ts         # 工具栏按钮配置
├── platform/                         # OHIF v3 工程本体（app=主应用，core/ui/i18n 等为框架）
├── ohif-chest-ct-dist-lungrads.tar.gz# 打包产物（2026-08-13 构建，与 platform/app/dist 内容同源）
├── remote_deploy.py                  # 远程部署脚本（上传→校验→切换→验证→失败自动回滚）
├── remote_inspect.py                 # 远程环境巡检脚本
└── serve_spa.py                      # 本地静态预览
```

## 本地开发与构建

```bash
yarn install                     # 工程根目录（Node 18+ / yarn 1.x）
yarn run dev                     # 开发模式（platform/app，默认 :3000）
yarn run build                   # 产出 platform/app/dist
```

自定义扩展通过 `extensions/chestCtAnnotation` 与 `modes/chestCtAnnotation` 自动加载，无需改动框架代码。

## 功能要点

- 肺结节勾画标注（画笔掩膜，labelmap 按结节 labelValue 区分多结节）
- 结节属性面板：密度类型、Lung-RADS 分级、体积/CT 值等字段
- 体积与 CT 值计算：调用 Cornerstone3D `utilities.segmentation.getStatistics`，
  体积(mm³) = 掩膜体素数 × pixelSpacing(X) × pixelSpacing(Y) × sliceSpacing，cm³ = mm³ ÷ 1000（2 位小数）
- 导出结构化 JSON 标注包
- 中文界面（应用名"DICOM阅片器"，页面标题"顺昌医疗影像标注工作台"）

## 部署

`remote_deploy.py` 执行流程：SFTP 上传 tar 包 → 解压到 `.new-<时间戳>` → 内容校验（grep 关键文案）→ 旧目录备份为 `.backup-<时间戳>` → 原子切换 → `nginx -t` + 本机 curl 验证 → 失败自动回滚。

SSH 连接配置（HOST/PORT/USER/PASSWORD）不落在本仓库，部署脚本从本机外部凭据文件解析读取。

## 已知事项

- **线上版本与仓库的对应关系**：线上资源时间戳为 2026-09-10 构建；本仓库源码为 fe-health 工作副本快照（2026-10-08 导入），8-13 的 tar 包为当时的构建产物。再次部署前请先核对版本，避免覆盖丢失。
- 仓库不含 `node_modules`（安装时生成）与 `platform/app/dist`（构建时生成，tar 包为其快照）。
- 本仓库为产品 demo 用途，与正式前端开发仓库（fe-health）相互独立，请勿混用。

<!-- CI 探针 2026-10-23：验证 pnpm store 缓存（运维），可删 -->
