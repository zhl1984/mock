# 标注平台检索测试服务

已于2026-11-04改造原DeepSearch演示服务器，保留模型文件与回退资料，使用现有Python环境，不安装新依赖。

## 已部署地址

- API：`https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443/api/platform`
- 健康检查：`GET /api/platform/health`
- S3服务地址：`https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443`
- 桶：`annotation-images`，前缀：`road-images/`
- 模型：Qwen3-VL-Embedding-2B，2048维，CUDA/float16，revision `9f2f7e710d6d81056aa5c0a4f04764fec6bb7bda`

MinIO仅监听服务器127.0.0.1:9002，控制台9003不对外暴露；Nginx仅代理本项目桶路径，文件读写在服务端签名。存储凭据位于服务器私有service.env，不写入前端或仓库。

## 运行和数据位置

- 源码：`/root/autodl-tmp/annotation-platform/semantic-search/`
- 对象：`/root/autodl-tmp/annotation-platform/objects/`
- 状态、向量、上传临时文件：`/root/autodl-tmp/annotation-platform/runtime/`
- 日志：`/root/autodl-tmp/annotation-platform/logs/`
- 启动：`bash /root/autodl-tmp/annotation-platform/semantic-search/start.sh`
- 运行环境：`/root/DeepSearch/.venv/bin/python`；复用`/root/DeepSearch/backend`模型适配器及原模型文件。

start.sh只启动本项目进程，不安装开机守护；重启容器后需执行该脚本。更新服务时，先核实api.pid对应命令为annotation-platform，再停止该PID并启动；不批量终止Python、MinIO或Nginx。

## 验收证据

- 服务器7项Python业务及HTTP测试通过，覆盖上传偏移、坏图、ZIP路径拒绝、CORS、候选生成和向量持久化。
- 真实上传3张道路图片，MinIO写入成功；向量任务3/3成功；中文查询返回3条实际相似度结果；原图可读取。
- 候选生成数据集保留文件引用与兼容向量；真实S3目录扫描导入复用3张图片；ZIP一张有效、一张损坏时有效部分入库并列出错误。
- API重启后原图、两个已建向量数据集及候选记录保留，存储探针继续成功。
- 前端本轮32项相关测试通过，另通过UUID兼容及上传回归测试；ESLint和生产构建通过。完整类型检查仍受模型管理模板断言与Vite配置存量问题阻塞。
- 按用户约定未做浏览器验收，用户刷新本地页面查看；服务改造已部署，前端本轮代码尚未推送到个人远端分支。

## 2026-11-06 生成模型与推荐短语（v0.9）

- 新增独立生成模型 `Qwen3-VL-2B-Instruct`，固定 revision `89644892e4d85e24eaac8bacfd4f463576704203`，权重 SHA256 `7de1838c87a5349b016c26a1c3f7d2bc400a3d485f95ef39a7059ffd734977a0`。
- 模型目录 `/root/autodl-tmp/annotation-platform/models/Qwen3-VL-2B-Instruct`；使用原有 Transformers 4.57.3、PyTorch 2.8.0/CUDA 环境，不新增 Python 包。生成服务独立进程，仅监听 `127.0.0.1:8767`，日志 `logs/generation.log`、进程号 `generation.pid`。
- `start.sh` 同时管理本项目生成服务和原平台API；检索API单独重启时不卸载生成模型。容器重启后仍需执行该启动脚本。
- 平台 `POST /recommendations` 生成并验证最多3条短语；`POST /test/generation` 执行真实生成探针；`GET /generation` 标识本项目生成桥接服务。前端生成服务地址为平台根地址加 `/generation`，不将本机8767端口暴露给浏览器。
- SQLite配置新增 `settings.generation`：`enabled`、`endpoint`、`model`；旧客户端保存保留此项，旧数据库首次加载自动补齐。密钥和SSH密码不进入仓库。
- 当前数据集真实可检索图片最多抽取8张视觉代表图，结合本人范围内有效历史生成候选；验证沿用当前门槛、候选筛选和相似抑制，不写个人历史。
- `POST /recommendations` 请求字段不变：`refresh:false` 仅允许每个账号在首次进入可用范围时自动尝试一次；首次手动换批同样登记初始化。SQLite 原子标记防止跨服务实例重复领取，失败或无命中也不自动重试；没有范围、关闭生成或无兼容索引不消耗首次机会。刷新页面、重新登录、超过10分钟和重启服务均不额外生成。
- 初始化后的 `refresh:false` 仅读取当前账号、当前稳定范围的持久短语，没有保存批次返回空列表，不读取原图或调用模型。范围包含场景ID、排序去重后的数据集ID、门槛、相似抑制、候选筛选、检索模型、生成地址和模型；文字输入、历史、样本和向量成员变化不触发自动刷新。生成关闭时隐藏已保存推荐，重新启用后继续读取。
- `refresh:true` 执行真实生成和验证，排除持久保存的该范围上批短语；成功后覆盖，失败保留上批。SQLite 独立表 `recommendation_users` / `recommendation_batches` 保存账号初始化和每账号最近64个成功范围，不增加 `/state` 字段；范围淘汰不恢复自动机会。生成结束仍重新校验完整上下文指纹，拒绝保存过程中范围、内容或历史已变化的结果。
- 更新前备份目录前缀 `backup-before-recommendations-`，包含源码及SQLite一致性备份；不替换或删除原图、已有向量及其他项目服务。

实测：后端25项、前端相关49项回归通过；公网生成连接测试及配置保存返回200。以现有501张可检索图片验证，推荐返回3条，首次约8秒，缓存读取约27毫秒；换批返回不同短语，历史数量保持59条、数据集保持6个。两模型同时就绪，实测显存约9GB；耗时与显存为本次测试观察，不作为生产承诺。按用户约定不做浏览器验收。

### 原有范围与回退

这是共享测试空间，尚未接入生产租户认证，不应将其解释为生产级权限和数据隔离。页面原登录和远端R0设置未改变。当前真实图片没有审核通过的标注来源，继承标注会明确阻止，不复用设计样例答案。

旧DeepSearch及派生版两个模型进程已停止，释放重复模型显存；模型与旧数据未删除。原启动配置及Nginx配置保存在`/root/autodl-tmp/annotation-platform/backup-before-platform/`；其他项目服务未停止。原DeepSearch根路径已退休，使用上方本项目API路径。
