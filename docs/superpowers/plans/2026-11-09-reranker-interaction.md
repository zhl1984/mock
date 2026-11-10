# 场景检索逐图重排实施计划（v0.9）

用户已确认1A/2A/3A/4B/5A/6A/7B，授权实现现有页面，不另做原型或浏览器验收。

## 已确认交互

- 召回取20/50/100，默认50；按向量排序、先去相似图再截断，不应用旧相似度门槛。推荐词验证仍用独立原门槛。
- 有勾选仅处理已选；否则处理本次召回全部。默认不过滤，设置重排相关度门槛后才剔除。
- 点击图标手动启动后台任务，正在处理项显示扫描线；仅真实完成数量驱动进度。
- 不符合项淡出并立即移除，其余卡片补位；处理中保留原顺序，完成后按相关度排序。
- 处理中允许滚动、锁定分页、勾选与入候选、相关度参数；不自动翻页。
- 停止为协作暂停：当前图结束后暂停，不再启动下一张；保留成功结果、失败信息和待处理图片，可继续。恢复不重复评分成功项。失败项可单独重试。
- 完成主结果仅含处理范围内成功且过门槛的图片；详情保留两种分数；门槛调整不再次推理。
- 历史保存同一次检索的原召回与重排阶段；候选来源保存两种分数、模型版本和加入时门槛。
- 新查询使旧响应失效并请求暂停旧任务。已有候选不因过滤被移除。模型故障不视为图片不相关。
- 原卡片尺寸、五列、信息、间距和分页位置不变；只增加工具栏图标、结果区进度及图片临时扫描层。

## 前后端契约

RerankTask = {id, searchId, userId, status:queued|running|pausing|paused|done|partial|failed,
sampleIds:string[], results:{sampleId,rerankScore}[], failures:{sampleId,reason}[],
activeSampleId:string|null, completed:number, total:number, model:string, revision:string,
threshold:number|null, error?:string}。

- POST /searches/{searchId}/rerank {userId,sampleIds,threshold:null|number} -> task
- GET /rerank-tasks/{id}?userId=... -> task
- POST /rerank-tasks/{id}/pause {userId} -> task
- POST /rerank-tasks/{id}/resume {userId,retryFailed?:boolean} -> task
- PUT /rerank-tasks/{id}/threshold {userId,threshold:null|number} -> task

全部沿用平台业务包装。快照字段rerank?:RerankTask；SearchQuery追加可选limit:20|50|100，旧请求无limit仍保持历史路径。图文分数不改写；候选来源追加可选rerankScore/rerankModel/rerankRevision/rerankThreshold。

## 实施与验证

- [x] 后端：先写任务边界测试，再实现按快照及用户校验、逐图进度、暂停继续、失败重试、版本防混用、持久化与旧门槛兼容。
- [x] 前端：API类型与响应校验、轮询composable及测试；卡片扫描和移除动画；图标/参数/进度/详情/候选来源。
- [x] 集成：相关前端与后端测试、格式/ESLint/类型/构建检查；部署前备份演示服务，仅重启本项目API，真实逐图任务验证。
- [x] 更新本地需求与旁栏v0.9 PRD，记录已测项、已有阻塞及未进行浏览器验收。

## 交付验证（2026-11-09）

演示API已部署。隔离目录72项后端测试通过；前端13个相关测试文件99项通过，生产构建和产物验证通过。真实模型20张任务在完成7张后暂停，暂停后进度不再增加，继续后20/20成功；重复启动返回同任务及原分数；门槛修改不重算；原始hits保持不变，仍为一条历史。验证账号的历史和任务记录已清理。服务器报告：rerank-interaction-verification.json。

页面按用户要求未做浏览器验收。完整类型检查仍受已有模型配置Vue模板语法和Vite扩展名问题阻塞。

## 视觉补充（用户确认1A/2A/3A/4A/5A）

进度迁至推荐词位置，有任务时隐藏推荐词及换批；暂停、完成后保留任务区，重新检索恢复。进度为蓝灰密集细格，百分比由真实完成数驱动。未完成的整张卡片使用30%淡红遮罩，当前图片使用蓝色半透明网格带向下扫描，完成后清除；暂停停止扫描并保留待处理遮罩。仅场景检索初始分页改为50，候选库和公共常量不变。

对应7项定向测试及变更文件格式、ESLint检查通过；用户自行刷新验收视觉。完整类型检查仍仅报告既有模型配置模板与Vite导入问题。

## 检索选项修订（1A/2A/3A/4C/5A/6A）

本轮取消用户召回Top-N限制，恢复向量门槛筛选；重排数量单独控制无勾选时的前N张。勾选优先，最多100，不静默截断。后台默认重排门槛独立必填，默认0.50，前端配置支持保存和重置。默认值不应被识别为模型版本变化。候选蓝色文件名、隐藏加入图标、取消选择常驻，布局保持。先测边界后实现；后端隔离测试通过再备份部署，前端定向测试、格式、ESLint及构建验证。

默认门槛最终确认为必填0.50；旧配置null迁移至0.50。逐次任务门槛仍可为null，表示当前任务不过滤。向量默认门槛显示名改为默认相似度。
