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

## 范围与回退

这是共享测试空间，尚未接入生产租户认证，不应将其解释为生产级权限和数据隔离。页面原登录和远端R0设置未改变。当前真实图片没有审核通过的标注来源，继承标注会明确阻止，不复用设计样例答案。

旧DeepSearch及派生版两个模型进程已停止，释放重复模型显存；模型与旧数据未删除。原启动配置及Nginx配置保存在`/root/autodl-tmp/annotation-platform/backup-before-platform/`；其他项目服务未停止。原DeepSearch根路径已退休，使用上方本项目API路径。
