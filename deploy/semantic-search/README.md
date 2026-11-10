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

## 2026-11-09 重排模型服务先行（v0.9）

本轮按用户确认只部署 Qwen3-VL-Reranker-2B 和后端独立评分能力，页面、请求重排期间的中间动效及原检索行为保持当前实现。接口、固定模型版本、运行参数、失败语义及重启回退方式见 [重排API说明](reranker-api.md)。后台新增 `settings.reranker`，旧客户端保存配置时保留该字段；默认不会自动执行重排。最终排序效果等待用户提供查询与预期图片后验收。

## 2026-11-09 重排交互与检索配置更新（v0.9）

- 全局默认重排相关度设为必填，默认0.50；旧配置缺失或为null时迁移为0.50。单次任务仍可清空门槛表示不过滤；图文向量服务配置文案改为“默认相似度”。
- 首次向量召回按相似度门槛过滤并去重，不再受旧 `query.limit` 截断；重排范围由界面数量或用户勾选决定。
- API 已更新至演示环境。更新前备份源码和 SQLite 数据库至 `/root/autodl-tmp/annotation-platform/backup-before-rerank-default-20261109-1600/`；重启后6个数据集和122条历史仍在，生成模型、重排模型及 MinIO 保持运行。
- 远端后端回归76项通过；API、生成模型及重排模型健康检查通过，真实重排连接探针返回模型 revision `4bd860ac4f15ad1897a214615cccc700f8f71818` 和评分。最终检索排序效果仍待用户提供查询与预期图片验收。
- 本地前端定向测试58项、ESLint、Prettier及生产构建通过。类型检查受两个模型弹窗语法错误及Vite配置导入扩展名错误阻塞，均为仓库既有错误；按用户约定未做浏览器验收。

## 2026-11-09 多模态大模型（v0.9）

- 已部署Qwen2.5-VL-7B-Instruct-AWQ，API配置地址为现有平台根地址加 `/multimodal`；`settings.multimodal` 已启用，支持地址、模型、独立开关、整页保存/重置和真实视觉连接测试。
- 独立worker监听127.0.0.1:8769，经现有8443平台入口代理；`GET /multimodal`读取健康，`POST /test/multimodal`执行真实图片问答，`POST /multimodal/v1/chat/completions`提供有界非流式图文调用。协议和限制见[multimodal-api.md](multimodal-api.md)。
- 模型文件位于 `/root/autodl-tmp/annotation-platform/models/Qwen2.5-VL-7B-Instruct-AWQ/`，从Qwen官方仓库的ModelScope镜像下载，每个文件固定revision并校验SHA256。部署版本 `awq-4f75e3de7265-dae4128bbfd2` 由两块权重身份标识；不冒充原始Hugging Face提交版本。逐文件来源与哈希记录在deployment.json。
- 独立运行环境 `multimodal-venv` 使用Transformers4.51.3、AutoAWQ0.2.9、Accelerate1.12.0、Tokenizers0.21.4、Datasets3.6.0，通过只读路径复用原PyTorch2.8.0/CUDA12.8。现有模型的Python环境未被改动。依赖清单在服务器 `multimodal-environment.txt`。AutoAWQ已停止维护，后续升级必须单独验证。
- 加载时明确保留原checkpoint中的未量化visual和lm_head，拒绝缺失、多余或形状不符的权重，避免输出层被错误量化后随机初始化。
- 启动由start.sh管理，PID为multimodal.pid，日志logs/multimodal.log；容器重启需手动执行start.sh。API重启不会卸载该模型。更新前源码与SQLite备份位于 `/root/autodl-tmp/annotation-platform/backup-before-multimodal-20261109/`；本轮保留6个数据集、2020张图片、149条历史及185个候选。
- 真实英文红色、蓝色图片问答通过；道路图片返回中文描述约2.9秒，公共平台连接探针约0.2秒，耗时仅为本次实测。中文纯色图片问答曾将红色误判为白色，因此连接探针使用英文颜色识别，连接成功不代表中文视觉准确率、检测置信度或预标注质量通过验收。
- 四模型同时运行后显存约20832MiB/32760MiB，剩余约11400MiB；这是当前负载观察，不是最大并发或显存峰值保证。本轮单并发、最多一图1048576像素、输入4096token、输出1024token，不提供自动标注或18项schema。
- 前端41项、远端后端82项测试、ESLint、Prettier和生产构建通过。完整类型检查仍被两个存量模型弹窗及Vite配置导入问题阻塞。用户刷新验收，未进行浏览器验证，未推送分支。

## 2026-11-09 重排后临时标注（v0.9）

- 已部署 `POST /api/platform/multimodal/annotate`。请求为 `{userId,searchId,taskId,sampleId}`，只允许本用户当前任务中已重排成功且过门槛的图片；不接受用户任意路径或URL。保存、查询历史及候选生成接口不接收或保存标注。
- 调用多模态模型生成18项中文自由取值标签、图文描述、car/traffic_sign/barrier检测框；缺失自评分保持null，界面明确标为模型自评。bbox按输入图像像素xyxy校验后映射回原图，框越界或JSON/schema不完整明确失败。当前调用遵循多模态服务1024输出token上限，描述精简；复杂场景若JSON被截断会报错，不伪造缺失内容。
- 前端逐张过线即入队，单并发推理；等待、运行、成功及失败仅在页面内存维护，失败手动重试；关详情、切图保留，刷新、离开页面、关闭浏览器或退出平台清空，账号或模型配置变化废弃旧响应。不使用localStorage、sessionStorage、IndexedDB、业务Store或服务器数据库保存结果。
- 图片详情参照 `/Users/zhl/Downloads/1.png`，采用目标检测、图文描述、结构化标签三个折叠分组；目标列表与叠框联动高亮、可显示隐藏，图片与框共用缩放旋转容器。文件信息将样本标识改为真实存储路径objectKey，缺失显示--。
- 更新前源码与SQLite备份为 `/root/autodl-tmp/annotation-platform/backup-before-temporary-annotation-20261109/`。只更新API，三个模型worker及MinIO保持运行。真实公网标注返回18项标签、描述和合法空检测列表，约11秒；调用前后平台state完全相同，不将这次样本的空检测列表冒充检测精度验收。
- 后端85项、前端9项相关测试通过；ESLint、格式与构建通过，完整类型检查仍有既有模型弹窗及Vite配置问题。未进行浏览器验收，用户刷新查看。

## 2026-11-09 标注并发优化（v0.9）

- 第一张重排过线图片立即触发标注，不等待整批重排、详情打开或扫描动画结束。页面请求池上限4路，完成后立即补位；过期响应、过滤取消和页面内存清理规则保留。
- 模型服务接受并发HTTP请求、最多2张相同生成参数图片微批推理、队列最多8项，凑批最多30ms；满载明确提示忙碌。单一模型线程管理Qwen2.5-VL的共享rope_deltas，避免多个generate线程串结果；左填充与逐项响应映射保证每张图片对应自己的结果。
- 真实同组两图串行22.667秒，合批18.321秒，总耗时降低19.2%，吞吐约增加23.7%；两张均返回完整18项标签，目标数量仍分别为0及2。两组输入指纹一致，未保存标注正文。当前测量是同组样本对比，不代表任意图片或每张首响应都加速。
- 四路真实图文探针均成功，耗时274/275/467/469ms；显存峰值21206→21782MiB，增加576MiB，剩余约10450MiB。向量、推荐、重排服务保持正常。
- 演示worker已部署，备份 `/root/autodl-tmp/annotation-platform/backup-before-microbatch-20261109/`。基准摘要保存在logs/annotation-serial-benchmark.json和annotation-parallel-benchmark.json，不含标注正文；前端17项、远端后端88项测试、ESLint、格式与构建通过。类型检查仍存在仓库已有模型弹窗及Vite配置错误。按用户要求不做浏览器验收，未推送分支。
- 回退并发可在服务器启动前设置ANNOTATION_MULTIMODAL_BATCH_SIZE=1并仅重启多模态worker；原模型及其他服务不变。

## 2026-11-09 取消摘要限制（v0.9）

- 删除caption及长文本标签的60字限制，改为按可见证据描述道路、天气光照、交通、设施及位置关系；完整JSON输出预算由1024提高至4096token，worker健康元数据同步。输入资源及结构校验继续保留。
- 已部署演示环境，备份backup-before-detailed-caption-20261109。后端90项回归通过，本地11项相关测试通过。两张真实图片中一张返回67字描述、18项标签，串行复测约13.63秒，调用前后平台state相同；另一张返回非法目标检测列表并明确失败，未绕过校验。解除摘要限制不保证模型一定达到示例的细节质量。
- 未改页面布局，未进行浏览器验收；刷新页面清除旧的内存摘要后再生成。

## 2026-11-10 中文自动驾驶标注提示词（v0.9.1）

- 采用用户确认的中文专家提示词及18项字段详细定义，明确只返回实际可辨识的car/traffic_sign/barrier，最多10个独立目标，未检测类别不补占位，无目标objects=[]。temperature=0、4096token及分组容错保持。
- 请求告知原图尺寸及等比缩放后尺寸，模型直接输出原图绝对像素xyxy；后端按原图范围验证，不再套用旧的缩放系数。源码入口build_annotation_prompt与parse_detections。
- 已部署演示API，备份backup-before-chinese-prompt-20261110；远端93项后端回归通过，本地14项相关测试和8项PRD迭代测试通过。公网两图实测分别约13.22/13.28秒，均返回18项标签、合法空检测列表且没有分组错误。两张caption仅43/48字，说明替换详细提示词不保证模型一定生成示例级长描述或正确检测；未据此宣称视觉精度通过验收。
- 标注正文仍不保存，按用户约定未做浏览器验收，未自动提交或推送本次提示词调整。

## 2026-11-10 Detection-first prompt comparison (v0.9.1)

- Both earlier English and current Chinese detection instructions were optimized and retried. The English version still produced duplicate boxes or invalid JSON. The selected Chinese version emits objects first, uses a valid numeric example without copying its coordinates, and explicitly closes the four-number bbox before score. Tags and caption requirements remain unchanged. See detection-prompts.md.
- Model coordinates now refer to the supplied image. The API validates that image boundary and maps once to original pixels; the public response remains original-pixel xyxy. This supersedes the earlier direct-original-coordinate instruction.
- Deployed with backup-before-detection-first-20261110. All 94 remote backend tests, 15 local related tests and 8 iteration tests passed. Three public API requests returned 1/1/7 car boxes, all 18 tags and nonempty captions, with no section errors; elapsed times were 16.76/16.84/24.57 seconds. State was unchanged and all four models remained healthy. These samples do not establish detector precision or recall.
- No annotation bodies were persisted. No additional inference requests, permissive text parsing or frontend behavior were introduced. Browser acceptance was not performed, per the user agreement. Changes were not committed or pushed.

## 2026-11-10 Grounding grid alignment (v0.9.1)

- Matched screenshot 55.png to source sha-be199c778c7b3db40409eda81809f932a4587fcdd5d5c2edeffa9567563596b2. Reproduced the displaced boxes: PIL prepared 768x577, but the actual vision processor used 756x588. Prompt dimensions and the coordinate basis disagreed with the visual input.
- Added prepare_annotation_image: both axes align to the 28-pixel merged patch grid within the existing 768 bound, minimum 56. The 1164x874 source now uses 756x560 throughout preparation, prompt, processor and coordinate validation. Four input shapes were checked against the actual installed processor grid; all remain unchanged. Original image and frontend overlay are unchanged.
- Deployed after backup-before-grounding-grid-20261110. The same public API sample returned four valid boxes; the foreground car changed from approximately [170,535,403,697] to [172,484,414,646]. A transient image overlay was visually checked against the real source and now encloses the cars. Another image returned one valid car box. Both returned 18 tags and a caption without section errors. Calls did not change platform state, and all four services remained healthy.
- 95 remote backend tests, 16 local related tests and 8 iteration tests passed. No browser acceptance was performed per user preference. The fix resolves this reproduced coordinate mismatch, not arbitrary model localization error; small or distant targets still require manual review. Annotation bodies were not persisted, and changes were not committed or pushed.

## 2026-11-10 Scene-specific multimodal prompts (v0.9.1)

- Added optional settings.multimodal.scenePrompts keyed by stable scene ID, validated nonempty and at most 3800 characters. Unconfigured scenes retain the installed default; older clients cannot accidentally erase saved overrides. GET /multimodal/prompt-template returns the actual installed template and its limit. The frontend edits per-scene drafts with shared save/reset and a current-scene restore-default action.
- Annotation resolves the scene from the owned search snapshot, fills actual visual image dimensions, revalidates the effective template before publishing, and returns sceneId/promptVersion. Other scenes' edits do not invalidate current inference. The frontend isolates cached results by scene and effective prompt. Existing 18-tag/caption/objects schema and transient annotation policy are unchanged.
- Deployed API only after backup-before-scene-prompts-20261110; existing four model workers retained. All 102 backend tests passed, including durable scene config, legacy-save preservation, template selection and stale response rejection. Public template read returned 3036 characters. Real public annotation and a memory-only scene override both returned 18 tags, one object and no section errors (13.79/11.96 seconds). State stayed unchanged and all four services remained healthy. No annotation body or test override was persisted.
- 56 frontend regression tests, 9 iteration tests, ESLint, formatting and Vite build passed. Existing model-modal syntax and Vite import-extension errors still block the full type check. Per the user agreement, no browser acceptance was performed and no commit or push was made.
- Structured tag names now remain on one line and align right on shared label tracks; capsule results stay to their right, two fields per row. Any unavoidable overflow is contained within the tag card.
