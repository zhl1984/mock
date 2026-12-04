# 多模态大模型API（v0.9）

配置地址为平台根地址加 `/multimodal`，模型名称为 `Qwen2.5-VL-7B-Instruct-AWQ`。前端配置保存独立的 `settings.multimodal: { enabled, endpoint, model }`，启用时仅允许本演示已部署的地址及模型；旧客户端未传此项则保留当前值。权限与其他检索配置一致，共享演示API沿用原有非生产鉴权边界。

| 方法 | 平台根地址下的路径                | 用途                                           |
| ---- | --------------------------------- | ---------------------------------------------- |
| GET  | `/multimodal`                     | 真实worker身份、版本及ready，不调用推理        |
| POST | `/test/multimodal`                | 提交配置草稿，执行真实图片问答；不自动保存草稿 |
| POST | `/multimodal/v1/chat/completions` | 使用当前已启用配置执行一次图文问答             |

连接测试提交 `{ "enabled": true, "endpoint": "<配置地址>", "model": "Qwen2.5-VL-7B-Instruct-AWQ" }`。成功数据包含 `ok/model/revision/elapsedMs`；以英文询问纯红色图片主色并校验实际回答，不以健康检查代替视觉推理。中文纯色问答曾出现误判，质量验收独立于连接测试。

图文调用使用OpenAI风格消息子集，外层沿用平台业务包装，并非任意OpenAI SDK的直接兼容地址。普通调用接受一条 user 消息，content 可为文本，或一段 text 和一张 image_url；图片仅允许内联 PNG/JPEG。结构预览可在纯文本 user 消息前加一条纯文本 system 消息（最多 1024 字符）。用户正文独立计 4000 个 Unicode 字符，系统指令不扣减正文额度；完整处理后的输入仍受 4096 token 上限约束。示例：

```json
{
  "model": "Qwen2.5-VL-7B-Instruct-AWQ",
  "messages": [
    {
      "role": "user",
      "content": [
        { "type": "text", "text": "请简要描述图片中能看见的道路与车辆。" },
        {
          "type": "image_url",
          "image_url": { "url": "data:image/jpeg;base64,<真实图片base64>" }
        }
      ]
    }
  ],
  "max_tokens": 512,
  "temperature": 0
}
```

成功响应为 `{code:"0",data:{model,revision,object:"chat.completion",choices:[{index:0,message:{role:"assistant",content:"实际回答"},finish_reason:"stop"}]},message:""}`。HTTP及业务码、模型身份、内容均须校验。当前finish_reason仅为非流式协议占位，达到token上限时可能截断；不代表完整schema或回答质量已校验。

限制：请求体6MiB；内联图片字符串最多400万字符，解码后最多1048576像素，视觉处理缩至最多768×768像素预算；文字1至4000字符，展开后上下文最多4096token；输出1至4096token，默认512；温度有限0至1，默认0；不支持流式、工具、视频、多轮或并行推理，繁忙直接失败。后端超时默认600秒，通过服务端环境变量ANNOTATION_MULTIMODAL_TIMEOUT设置；结构预览前端等待660秒、网关保留余量，普通请求不统一延长。超时、繁忙／推理失败、连接失败及模型HTTP拒绝分别保留具体原因。未启用、图片无效、模型繁忙/不可用、超时、显存不足和错误响应均明确失败，不回退其他模型，不写检索历史或保存上传图片。

回退：保留模型及文件，按multimodal.pid核对owned worker后停止；恢复备份的API源码并重启API。正常情况下仅关闭配置即可停止对外调用，关闭开关不卸载模型。数据库备份仅用于事故恢复，不在普通代码回退时覆盖用户新数据。

## 重排后的临时标注

`POST /multimodal/annotate` 提交 `userId/searchId/taskId/sampleId` 四个字符串。服务读取本用户当前重排任务中过门槛样本的受控原图，调用多模态模型；结果仅在请求中存活，不保存到state、任务、候选、数据库或文件。返回平台包装中的 `sampleId/model/revision/schemaVersion/width/height/tags/caption/objects`；schemaVersion为road-v1，tags严格18键，objects各含id/label/bbox/score，对外bbox为原图像素xyxy（模型按实际输入图像定位，后端校验后按真实宽高各换算一次），score为0至1模型自评或null，不是校准置信度。18键及含义见annotation.py的TAG_KEYS/TAG_NAMES。前端仅保存本次页面内存，失败可重试，退出或刷新清空。

推理前后重新验证账号、当前taskId、成功分数和门槛；不属于范围、配置关闭/变化、源图不可用、非JSON、缺字段或无效坐标均明确失败。未检出指定类别允许objects为空，不捏造框或分数。

## 并发优化（2026-11-09，优先于旧单并发说明）

同一worker并发接收请求，内存队列最多8项，兼容参数最多2张合批，等待凑批最长30ms；只有一个模型执行线程，避免共享rope状态冲突。单请求仍最多一图，输出、消息格式及临时标注协议不变，关闭时取消未执行队列。健康信息新增activeRequests/queuedRequests/maxBatchSize/maxPendingRequests，busy表示正在执行，不代表推理已成功。浏览器以4路并发调用临时标注接口，第一张过线立即开始；不增加服务器标注持久化。

## v0.9 详细图文描述

临时标注请求使用4096token总输出预算，不再要求caption与长文本标签少于60字。caption按可见证据提供完整中文段落，覆盖视角、道路与车道、天气光照、交通参与者、设施和背景位置关系；不虚构、不凑字。完整JSON、18字段、检测框及输入/响应资源边界保持校验，前端刷新后重新生成以清除本页已缓存的旧摘要。

## v0.9 标注分组错误

合法JSON中三类结果独立校验；失败组通过sectionErrors对象的objects/caption/tags键返回错误文字，分别使用空数组/空字符串/空对象占位，禁止把无效检测框或缺失标签当作成功结果。有效组保持原数据结构；没有错误时sectionErrors为空对象。前端始终保留三个分类页签，只在错误组显示错误与重试，正常空检测列表仍显示未检测到目标。整份JSON非法、三组全失败或账号/任务/服务请求失败仍返回整体错误。重试调用完整标注接口，但页面只补此前失败组并保留此前有效内容；全部结果仍仅当前页面内存。

## v0.9.1 中文自动驾驶提示词

采用用户确认的中文专家提示词及18字段定义，caption详细描述六个可见维度，temperature=0。只输出实际检测到的car/traffic_sign/barrier独立目标，最多10个；不对未检测到的类别补空框、空对象或0分占位，无目标objects=[]，不影响其他两组。图片仍等比缩至768×768范围，bbox要求原图绝对像素，后端不重复映射。检测框合法性与三组独立错误继续校验，无法凭提示词保证模型检测准确率。

## v0.9.1 目标检测优先修正

模型JSON先输出objects，再输出tags和caption；检测示例为合法数字数组，禁止照抄。bbox四数数组必须先闭合，再输出独立score。只检查实际可辨识三类目标，同物体不重复。模型坐标使用实际输入图宽高，后端按输入边界校验再映射原图；对外仍为原图像素xyxy，不改变前端协议。新旧英文/中文检测部分均已重试，中文更稳定；完整对比与已知局限见detection-prompts.md。未增加自动重试请求或非JSON猜测解析。

## v0.9.1 视觉网格尺寸一致性

临时标注输入在768范围内将两边对齐28像素视觉网格（最小边56），避免qwen_vl_utils及processor再次改变图像尺寸。提示词声明、检测框输入边界和原图换算使用同一尺寸。例：1164×874原图按756×560输入，模型processor维度仍为756×560，输出按各轴比例映射原图；不对前端绘框增加固定偏移。实际画面仍用原图，输入近似比例对齐不改原数据。

## v0.9.1 按场景维护提示词

settings.multimodal.scenePrompts为可选场景ID到完整提示词的字典，例如{"1":"...","2":"..."}，每项非空且最多3800字符，ID为正整数形式的字符串。场景没有提示词时前端不发起标注，服务端也拒绝对应的标注请求；旧客户端未提供该字段时保留已保存值，显式空字典清空所有场景提示词。配置仅保存提示词，不保存标注正文。

GET /multimodal/prompt-template只读返回prompt/maxLength，模板含{image_width}、{image_height}占位符。实际标注从本用户快照query.sceneId选择内容，运行时补充真实视觉输入尺寸，返回附加sceneId和模板SHA256 promptVersion。推理完成前对当前场景有效模板及模型配置重新校验，防止返回旧配置结果；其他场景提示词修改不干扰当前请求。连接探针仍只测试模型可用性，不执行场景模板。

第 2 步：重排创建请求新增可选 `annotationPrompt`，为当前商户关联模板的原文（1 至 3800 字）或显式 `null`（仅做重排）。服务在同一数据库事务内固定正文，任务接口只返回 `annotationPromptVersion`（SHA-256 或 `null`）。后续标注和重试按任务取快照，替换模板不影响已创建任务。旧客户端省略字段时在创建时固定旧 `scenePrompts`；升级前已有任务仍读取旧配置。只读默认模板不参与推理兜底，标注输出协议不变。
