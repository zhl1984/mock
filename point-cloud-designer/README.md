# 自动驾驶 4D 标注工作台 Demo

基于 Xtreme1 `pc-tool`（Vue3 + Three.js + Ant Design Vue）的纯前端演示，不连接后端 API。

## 启动

```bash
npm install
npm run dev
```

浏览器打开后会自动进入 **标注工作台**（无需 token / query 参数）。

**默认数据集**：`xtreme1-lidar-fusion-trial`（通过 Vite 以 `/trial/*` 静态服务，不复制大文件到 `public/`）。

### 工作台模式（标注 / 质检）

同一套前端应用，用 URL 参数切换：

| 方式 | 说明 |
| --- | --- |
| 默认 / `?mode=annotate` | 标注工作台（可创建/编辑/删除框与属性） |
| `?mode=qc` | 质检工作台（标注只读；可导航、选中查看、写质检评论） |
| `/#/?mode=qc` | 亦支持 hash query（`location.search` 优先于 hash） |

可与数据集组合，例如：`?dataset=tiny&mode=qc`。

**质检工作台**

- 顶部显示「质检模式」；不可创建/编辑/删除框、改属性、拷贝帧、插值、提交保存类操作
- Header 靠近 Clip 导航：`质检评论`（Clip 级）、`质检历史`
- 选中对象后，EditClass 面板出现对象级 `质检评论`
- 评论人固定 mock：`质检员-张三`；写入 `localStorage`，key：`car-demo-qc-comments-v1:{dataset}:{clipId}`

**标注工作台**

- 当当前 Clip（含其帧/对象）已有质检评论时，Header 出现 `查看质检意见`（只读历史列表）

### 数据集切换

| 方式 | 说明 |
| --- | --- |
| 默认 / `?dataset=trial` | Xtreme1 lidar+多相机融合试用集（2 帧，约 4.7MB/帧 PCD + 4 路 JPG） |
| `?dataset=tiny` 或 `?dataset=demo` | `public/demo` 生成的小样本 PCD（6 帧，无相机图） |
| env `VITE_DEMO_DATASET=tiny` | 构建/启动时默认改回小样本 |

生成小样本点云：`npm run generate:pcd`（`predev` 会自动执行）。

## Demo 能力

- **任务 / Clip / 帧**：最小标注单元为 Clip（多帧序列）；一个任务含多个 Clip。顶部 Header 提供「上一段 / 下一段」与 `Clip n/m` 指示，切换时重置到该 Clip 第 0 帧；帧级时间轴导航不变
- 连续帧切帧、Cuboid 创建/编辑、三视图、TrackingId、TimeLine、EditClass
- 属性分层（实例级 / 帧级）、延续下一帧继承高亮、提交前校验
- 单帧 / 叠帧切换（示意叠加，无真实 ego_pose）
- 首末关键帧线性插值 + 时间轴插值帧虚线区分
- 本地 `localStorage` 保存 + JSON 导出（按 **数据集 + Clip** 分 key，互不串数据）
- **质检工作台**（`?mode=qc`）：只读查看 + Clip/对象质检评论 + 历史列表；标注侧可查看质检意见
- Trial：左侧 ImgView 显示 4 路相机；标定来自 `camera_config`；`result/00.json` 框体映射到中文 79 类树（空 class 按尺寸推断为「轿车」）
- 小样本任务默认 3 个 Clip（首段仍为完整 6 帧，兼容 smoke）；试用集任务默认 3 个 Clip

## Smoke

- `npm run smoke` / `smoke:lite` 仍针对 **tiny** 小样本（插值轨道、6 帧等断言），并附带质检模式检查。请用：

```bash
DEMO_URL=http://127.0.0.1:3200/?dataset=tiny npm run smoke:lite
```

## 明确不做

真实标定叠帧、多 sweep、轨迹拆并审计、项目管理 / 标签后台、后端质检流（当前仅为前端 localStorage 演示）。


## 从 GitLab 拉取

```bash
git clone http://git.whdei.com:8929/ZhangJianlong/car-demo.git
cd car-demo
```

已有仓库更新：

```bash
git pull
# 必须重新构建静态资源，否则线上仍是旧 dist（仅 restart 旧脚本不会 build）
npm run build
./scripts/car-demo-service.sh restart
# 修好后的 restart 会强制 npm run build，也可直接：
# ./scripts/car-demo-service.sh restart
```

首次部署再按下方「部署到服务器」执行 `npm install` 与构建。试用数据目录 `xtreme1-lidar-fusion-trial`（约 11MB）已纳入仓库。

## 部署到服务器（纯前端静态站）

本项目无后端、无 Vue Router history 路由，入口就是根路径 `index.html`（用 `?dataset=` 切换数据集即可）。推荐 **构建静态资源后用 nginx / `npx serve` 托管**。

`npm run build` 会把 `xtreme1-lidar-fusion-trial` 复制到 `dist/trial`，这样生产环境 `/trial/*` 与开发环境一致。仅需小样本时可跳过复制：`COPY_TRIAL=0 npm run build`。

### 方案 A（推荐）：build + 静态托管

#### Linux 服务器

```bash
# 1) 安装 Node.js 18+（示例：NodeSource / 已有 nvm 可跳过）
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 2) 上传项目到服务器后进入目录（或 git clone）
cd /opt/car-demo   # 按实际路径改

# 3) 安装依赖并构建（默认含 trial → dist/trial）
npm install
npm run generate:pcd   # 确保 public/demo 小样本存在（可选但建议）
npm run build

# 仅 tiny、不打包 trial 时：
# COPY_TRIAL=0 VITE_DEMO_DATASET=tiny npm run build

# 4a) 临时预览（监听 0.0.0.0:3200）
npx --yes serve -s dist -l 3200
# 或：npm run preview

# 4b) nginx 示例（把 root 指到 dist）
# sudo nano /etc/nginx/sites-available/car-demo
```

nginx 站点配置示例：

```nginx
server {
    listen 80;
    server_name your.server.ip;   # 或域名
    root /opt/car-demo/dist;
    index index.html;

    # 静态资源；无 history 路由，不必 try_files 回退，写上也无妨
    location / {
        try_files $uri $uri/ /index.html;
    }

    # trial 已在 build 时复制到 dist/trial；若未复制可改为 alias：
    # location /trial/ {
    #     alias /opt/car-demo/xtreme1-lidar-fusion-trial/;
    # }
}
```

```bash
sudo ln -sf /etc/nginx/sites-available/car-demo /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 防火墙（按发行版二选一）
sudo ufw allow 80/tcp
# 或 cloud 安全组放行 80 / 3200
```

访问：

- 默认 trial：`http://服务器IP/`
- 小样本：`http://服务器IP/?dataset=tiny`

#### Windows 服务器（类似）

```powershell
cd D:\deploy\car-demo
npm install
npm run generate:pcd
npm run build
# 仅 tiny：
# $env:COPY_TRIAL="0"; $env:VITE_DEMO_DATASET="tiny"; npm run build

npx --yes serve -s dist -l 3200
# 防火墙放行入站 TCP 3200（或用 IIS/nginx for Windows 指到 dist）
```

### Linux 后台服务脚本（推荐常驻）

构建完成后可用仓库自带脚本以后台方式管理 `npx serve`（默认监听 `0.0.0.0:3200`）：

```bash
chmod +x scripts/car-demo-service.sh
./scripts/car-demo-service.sh start     # 启动（dist 缺失或源码更新时自动 npm run build）
./scripts/car-demo-service.sh status    # 查看 PID / 端口 / 最近日志
./scripts/car-demo-service.sh restart   # 始终先 npm run build，再重启（git pull 后用这个）
./scripts/car-demo-service.sh stop      # 关闭
```

**注意**：`git pull` 之后必须重新构建；旧版脚本的 `restart` 只重启进程、不会 `npm run build`，浏览器会继续看到旧前端。当前脚本的 `restart` 会强制构建。

- PID：`logs/car-demo.pid`，日志：`logs/car-demo.log`
- 可改端口：`PORT=8080 ./scripts/car-demo-service.sh start`
- 任意目录调用均可（脚本会定位到仓库根目录）

### 方案 B：服务器上直接跑 Vite 开发服（仅内网演示）

```bash
cd /opt/car-demo
npm install
npm run generate:pcd
npm run dev -- --host 0.0.0.0 --port 3200
# /trial/* 由 vite.config.ts 中间件提供，无需复制到 dist
```

开发服不适合生产；请用方案 A。

### 数据集体积取舍

| 目标 | 做法 |
| --- | --- |
| 默认 trial + tiny 都可用 | 正常 `npm run build`，上传完整仓库（含 `xtreme1-lidar-fusion-trial`） |
| 只要 tiny（更小产物） | `COPY_TRIAL=0 VITE_DEMO_DATASET=tiny npm run build`，可不上传 trial 目录 |
| 已构建但想用 nginx 挂 trial | `location /trial/ { alias /path/to/xtreme1-lidar-fusion-trial/; }` |
