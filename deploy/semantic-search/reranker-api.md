# 重排服务与逐图任务接口（v0.9）

独立评分API继续提供无状态批量评分；场景检索新增按固定快照运行的逐图持久任务。页面通过平台API操作任务，不直接访问模型进程。

## 模型与运行参数

- 模型：Qwen3-VL-Reranker-2B。
- 固定revision：`4bd860ac4f15ad1897a214615cccc700f8f71818`。
- 权重SHA256：`466ec01961061e9d7f804b4fb1625fb6f406106cd1567e026096d4736fa9d5b9`。
- 官方适配文件：模型仓库 `scripts/qwen3_vl_reranker.py`，SHA256为 `bd5d2f5d97fc4a738864d93f6b15d8850243e60da4484f3ea78867a46efdebd6`。
- 采用官方图文提示与yes/no评分头；包装层严格传播图片处理错误，不调用官方适配器的NULL占位降级。校验官方文件后，仅在内存加载时去掉未使用的 `from scipy import special` 导入，避免引入新依赖。
- 复用原PyTorch 2.8.0+cu128、Transformers 4.57.3、qwen-vl-utils 0.0.14；独立进程、bfloat16、SDPA。
- 图片传输由平台后端读取登记样本原图，处理EXIF方向后最长边缩到1024px；模型最大像素默认524288。原文件不修改，不重建已有Embedding向量。
- 后端环境变量：`ANNOTATION_RERANK_TIMEOUT` 默认180秒、`ANNOTATION_RERANK_MAX_PIXELS` 默认524288、`ANNOTATION_RERANK_MODEL` 默认本项目模型目录。
- 内部监听 `127.0.0.1:8768`，不对公网开放端口；一批最多100张，同一时刻仅一批推理，繁忙时明确拒绝额外批次。

## 平台入口

以下路径均相对于平台API根地址：

```text
https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443/api/platform
```

| 方法 | 路径              | 用途                                                       |
| ---- | ----------------- | ---------------------------------------------------------- |
| GET  | `/reranker`       | 实际worker就绪、版本、批次上限和繁忙状态，不执行推理       |
| POST | `/test/reranker`  | 用纯红色图片执行真实图文评分，验证配置及模型可调用         |
| POST | `/reranker/score` | 根据查询词和已登记样本ID返回重排相关度及逐项失败           |
| GET  | `/state`          | 现有接口，包含后台新增的 `settings.reranker` 配置          |
| PUT  | `/settings`       | 现有接口，兼容保存重排配置；旧客户端未携带该项时保留后台值 |

沿用现有 `{code,data,message}` 包装及演示CORS规则。当前仍是共享演示空间，既有生产租户认证尚未接入；本次新增评分接口不扩充其权限能力。

## 配置与连接测试

```json
{
  "enabled": true,
  "endpoint": "https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443/api/platform/reranker",
  "model": "Qwen3-VL-Reranker-2B"
}
```

上述对象作为 `settings.reranker` 保存；连接测试将同一对象直接提交到 `POST /test/reranker`。演示接口仅接受本项目已部署的服务地址和模型，不支持探测任意外部地址。模型超时不在页面配置。

## 评分请求与响应

请求：

```json
{
  "query": "道路上的红色汽车",
  "sampleIds": ["实际存在的样本ID-1", "实际存在的样本ID-2"]
}
```

查询去除首尾空白后限制1至1000字。样本必须存在、不得重复，单批1至100个。接口不接受图片URL、对象存储路径或服务器文件路径。

成功响应结构如下；数值仅用于说明结构，不是实测效果：

```json
{
  "code": "0",
  "data": {
    "model": "Qwen3-VL-Reranker-2B",
    "revision": "4bd860ac4f15ad1897a214615cccc700f8f71818",
    "requested": 2,
    "succeeded": 1,
    "failed": 1,
    "results": [{ "sampleId": "实际存在的样本ID-1", "rerankScore": 0.8 }],
    "failures": [
      { "sampleId": "实际存在的样本ID-2", "reason": "原图不可用或超出处理限制" }
    ],
    "elapsedMs": 1000
  },
  "message": ""
}
```

`results` 按相关度降序，同分按样本ID稳定排序。失败样本不会得到伪造分数；调用方须判断 `succeeded` 和 `failed`，不能把业务码0单独解释为所有图片均完成。响应中只包含重排分数，调用方以 `sampleId` 关联已有向量分数，不覆盖原相似度。

部分失败重试可仅提交失败样本ID，查询词保持不变；当前阶段评分接口不自动缓存或落历史，后续重排业务层负责缓存、模型版本一致性和历史联动。服务关闭、超时或繁忙均返回明确错误，原向量服务继续独立运行。

## 启动、日志与回退

- 模型目录：`/root/autodl-tmp/annotation-platform/models/Qwen3-VL-Reranker-2B`。
- 验证完成的模型以 `deployment.json` 标记；启动脚本仅在此文件存在时尝试启动worker。
- 启动：`bash /root/autodl-tmp/annotation-platform/semantic-search/start.sh`。
- PID：项目根目录 `reranker.pid`；日志：`logs/reranker.log`；下载日志：`logs/reranker-download.log`。
- 沿用已有启动模式，不额外安装开机守护；容器重启后需运行启动脚本。
- 备份位置由服务器本地 `reranker-backup-path.txt` 记录；包含部署前源码及通过SQLite backup生成的一致性 `platform.sqlite`，备份完成已验证完整性。
- 回退时先核对PID命令确为本项目worker或API，仅停止对应进程；恢复备份源码后启动原API。不批量终止Python，不删除模型、原图、向量或现有MinIO。
- 本轮迁移仅新增后台配置。通常无需恢复数据库；只有确认要丢弃备份之后的全部数据变更时才考虑数据库恢复，避免覆盖用户后续操作。

## 验证记录

2026-11-09 已完成演示环境部署，公网就绪状态及真实图文连接测试通过。连接探针实际相关度0.6796875，后端耗时1198ms。使用现有道路图片和“道路上的汽车”查询检查调用、批次及排序契约，并非用户预期图片的效果验收。

| 图片数量 | 公网完整请求耗时 | 后端处理耗时 | 成功/失败 |
| -------- | ---------------- | ------------ | --------- |
| 1        | 0.632秒          | 0.268秒      | 1/0       |
| 20       | 10.295秒         | 4.035秒      | 20/0      |
| 50       | 11.219秒         | 9.330秒      | 50/0      |
| 100      | 19.377秒         | 16.813秒     | 100/0     |

上述为单次实测，公网连接开销有波动，不作为固定性能承诺；后端耗时包括原图读取和图像准备，不仅是GPU推理。三个模型并存及探针结束后，GPU使用13558MiB、剩余18673MiB（总计32760MiB）。

- 原向量连接探针通过（2048维，747ms），推荐词生成模型探针通过（140ms），S3真实写/读/删探针通过。
- 验证前后均为6个数据集、2020张图片、108条检索历史、205条候选、5个向量任务；独立评分没有新增历史或改变候选。
- 隔离目录后端52项测试通过；本地8项无GPU测试、Python语法、启动脚本语法及变更Markdown格式检查通过。
- 部署备份为 `/root/autodl-tmp/annotation-platform/backup-before-reranker-20261109-120104`；SQLite完整性检查通过，备份向量表含2020行。
- 实测报告保存在服务器 `reranker-verification.json`，部署及验证日志分别为 `logs/reranker-deploy.log` 与 `logs/reranker-verification.log`。
- 用户提供的查询与预期图片尚未收到，排序效果验收待补。页面、中间动效、完整重排快照缓存与历史联动按用户要求暂缓。

## 场景检索逐图持久任务

以下路径均相对于 `/api/platform`，返回 `{code:"0",data:task,message:""}`；范围、用户、参数及状态冲突返回 HTTP400、`code:"INVALID_REQUEST"`。

| 方法 | 路径                           | 输入                                       |
| ---- | ------------------------------ | ------------------------------------------ |
| POST | `/searches/{searchId}/rerank`  | `{userId,sampleIds,threshold?:null或0到1}` |
| GET  | `/rerank-tasks/{id}`           | 查询参数 `userId`                          |
| POST | `/rerank-tasks/{id}/pause`     | `{userId}`                                 |
| POST | `/rerank-tasks/{id}/resume`    | `{userId,retryFailed?:boolean}`            |
| PUT  | `/rerank-tasks/{id}/threshold` | `{userId,threshold:null或0到1}`            |

公开任务字段严格为：`id,searchId,userId,status,sampleIds,results,failures,activeSampleId,completed,total,model,revision,threshold`，异常中断时可有 `error`。`results` 为 `{sampleId,rerankScore}[]`，`failures` 为 `{sampleId,reason}[]`。`activeSampleId` 和 `threshold` 总是显式返回字符串/数值或 null，不省略。`completed` 始终为成功与失败项数之和；`total` 为固定处理范围数。

- `queued` 等待单 worker；`running` 逐张调用真实 Gateway；`pausing` 等待当前图片完成；`paused` 保留完成项和待处理项；全部成功为 `done`、部分失败为 `partial`、全部失败为 `failed`。失败无伪造分数。
- sampleIds 必须为当前 userId 的既有快照 hits 内1至100个不重复的样本。首次启动固定该快照的处理子集；重复 start（含同集合不同顺序）返回原任务与成功缓存，不重复推理。更换子集必须新建检索。相同范围在非活动状态可只改变门槛；活动状态门槛冲突明确拒绝。
- pause 在当前图片完成后停止领取下一张。resume 跳过所有已完成成功与失败项；`retryFailed:true` 清理失败项后重试失败和未处理项，不重复成功项。仍在 queued/running/pausing 时拒绝 resume。失败重试过程中 completed 根据实际保留的结果重新计数。
- 模型、revision 和配置固定为任务启动时值。每张推理前后校验，配置变化时转 paused、丢弃不兼容的在途结果，保留原成功项，恢复原配置后可继续。旧模型 revision 的任务不能恢复到当前模型混合评分。
- SQLite 独立保存任务和私有配置，每次进度与当前 `snapshot.rerank` 同事务提交。应用创建即初始化管理器；重启将未完成活动任务恢复为 paused，activeSampleId 清空，成功及失败项不丢失。关闭应用时等待当前图结束后停止 worker。
- 原 snapshot.hits、向量分数及顺序保持完整；门槛不改写 hits，不再次推理。页面按任务成功结果与门槛派生过滤和终态排序。
- 存在重排任务时，加入候选拒绝活动任务、失败项、待处理项、范围外或低于当前门槛的样本。有效来源自动追加 `rerankScore/rerankModel/rerankRevision/rerankThreshold`；原 score 和检索来源保留，旧候选不因过滤删除。同一来源及门槛重复加入不生成重复来源。
- `POST /searches` 可选 `query.limit:20|50|100`：仅用户实际检索绕过旧相似度门槛，按向量排序、去相似图后截断。不传 limit 保持原行为；推荐验证（record=False）即使携带 limit 仍按原门槛检索。matched 计全部门槛前匹配，suppressed 仅计相似抑制，不包含 topN 截断数。

本轮本地验证：42项无GPU业务测试通过，相关Python编译检查通过。FastAPI在本地未安装，新增 `test_rerank_task_http.py` 及既有HTTP/模型服务测试需在已有服务器环境执行；尚未进行本轮任务部署或真实模型逐图验收。

## 2026-11-09 逐图任务已部署

服务新增快照绑定的任务接口及真实逐图进度，协议见实施计划。任务保存到独立SQLite表并同步到检索历史rerank字段，重启后在途任务恢复为暂停。前端通过400ms轮询获取真实完成数和activeSampleId，不推算进度。后台协作停止在当前图结束后生效，继续复用成功分数；默认50张召回、20/50/100可选，独立相关度门槛空值表示不过滤。

本轮72项后端回归通过。公网真实20图任务暂停于完成7张，继续后20/20成功，分数缓存、单条历史及阈值不重算验证通过；测试创建的专用账号历史与任务已清理。部署备份位于/root/autodl-tmp/annotation-platform/backup-before-rerank-interaction-20261109-141319；运行报告为rerank-interaction-verification.json。

现已接入场景检索页面，原服务先行与页面暂缓为历史阶段说明。页面沿用原卡片布局，新增扫描层、进度和控制操作；本轮按用户约定不做浏览器验收。

### 默认重排相关度配置（2026-11-09）

`settings.reranker.threshold` 为必填默认值，默认0.50，范围含0和1。旧服务器配置缺失或为null时迁移到0.50；旧客户端PUT未携带reranker时保留已保存值。单次任务接口仍允许threshold为null以表达本次不过滤，此值保存在单次任务，不允许作为全局默认值。改变默认值不重写运行任务、历史阈值或已缓存分数。
