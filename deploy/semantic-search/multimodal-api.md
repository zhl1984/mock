# 多模态大模型API（v0.9）

配置地址为平台根地址加 `/multimodal`，模型名称为 `Qwen2.5-VL-7B-Instruct-AWQ`。前端配置保存独立的 `settings.multimodal: { enabled, endpoint, model }`，启用时仅允许本演示已部署的地址及模型；旧客户端未传此项则保留当前值。权限与其他检索配置一致，共享演示API沿用原有非生产鉴权边界。

| 方法 | 平台根地址下的路径                | 用途                                           |
| ---- | --------------------------------- | ---------------------------------------------- |
| GET  | `/multimodal`                     | 真实worker身份、版本及ready，不调用推理        |
| POST | `/test/multimodal`                | 提交配置草稿，执行真实图片问答；不自动保存草稿 |
| POST | `/multimodal/v1/chat/completions` | 使用当前已启用配置执行一次图文问答             |

连接测试提交 `{ "enabled": true, "endpoint": "<配置地址>", "model": "Qwen2.5-VL-7B-Instruct-AWQ" }`。成功数据包含 `ok/model/revision/elapsedMs`；以英文询问纯红色图片主色并校验实际回答，不以健康检查代替视觉推理。中文纯色问答曾出现误判，质量验收独立于连接测试。

图文调用使用OpenAI风格消息子集，外层沿用平台业务包装，并非任意OpenAI SDK的直接兼容地址。当前仅接受一条user消息，content可为文本，或一段text和一张image_url；图片仅允许内联PNG/JPEG，不下载任意URL。示例：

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

限制：请求体6MiB；内联图片字符串最多400万字符，解码后最多1048576像素，视觉处理缩至最多768×768像素预算；文字1至4000字符，展开后上下文最多4096token；输出1至4096token，默认512；温度有限0至1，默认0；不支持流式、工具、视频、多轮或并行推理，繁忙直接失败。后端超时默认100秒，通过服务端环境变量ANNOTATION_MULTIMODAL_TIMEOUT设置。未启用、图片无效、模型繁忙/不可用、超时、显存不足和错误响应均明确失败，不回退其他模型，不写检索历史或保存上传图片。

回退：保留模型及文件，按multimodal.pid核对owned worker后停止；恢复备份的API源码并重启API。正常情况下仅关闭配置即可停止对外调用，关闭开关不卸载模型。数据库备份仅用于事故恢复，不在普通代码回退时覆盖用户新数据。

## 重排后的临时标注

`POST /multimodal/annotate` 提交 `userId/searchId/taskId/sampleId` 四个字符串。服务读取本用户当前重排任务中过门槛样本的受控原图，调用多模态模型；结果仅在请求中存活，不保存到state、任务、候选、数据库或文件。返回平台包装中的 `sampleId/model/revision/schemaVersion/width/height/tags/caption/objects`；schemaVersion为road-v1，tags严格18键，objects各含id/label/bbox/score，bbox为原图像素xyxy，score为0至1模型自评或null，不是校准置信度。18键及含义见annotation.py的TAG_KEYS/TAG_NAMES。前端仅保存本次页面内存，失败可重试，退出或刷新清空。

推理前后重新验证账号、当前taskId、成功分数和门槛；不属于范围、配置关闭/变化、源图不可用、非JSON、缺字段或无效坐标均明确失败。未检出指定类别允许objects为空，不捏造框或分数。

## 并发优化（2026-11-09，优先于旧单并发说明）

同一worker并发接收请求，内存队列最多8项，兼容参数最多2张合批，等待凑批最长30ms；只有一个模型执行线程，避免共享rope状态冲突。单请求仍最多一图，输出、消息格式及临时标注协议不变，关闭时取消未执行队列。健康信息新增activeRequests/queuedRequests/maxBatchSize/maxPendingRequests，busy表示正在执行，不代表推理已成功。浏览器以4路并发调用临时标注接口，第一张过线立即开始；不增加服务器标注持久化。

## v0.9 详细图文描述

临时标注请求使用4096token总输出预算，不再要求caption与长文本标签少于60字。caption按可见证据提供完整中文段落，覆盖视角、道路与车道、天气光照、交通参与者、设施和背景位置关系；不虚构、不凑字。完整JSON、18字段、检测框及输入/响应资源边界保持校验，前端刷新后重新生成以清除本页已缓存的旧摘要。

## v0.9 标注分组错误

合法JSON中三类结果独立校验；失败组通过sectionErrors对象的objects/caption/tags键返回错误文字，分别使用空数组/空字符串/空对象占位，禁止把无效检测框或缺失标签当作成功结果。有效组保持原数据结构；没有错误时sectionErrors为空对象。前端始终保留三个分类页签，只在错误组显示错误与重试，正常空检测列表仍显示未检测到目标。整份JSON非法、三组全失败或账号/任务/服务请求失败仍返回整体错误。重试调用完整标注接口，但页面只补此前失败组并保留此前有效内容；全部结果仍仅当前页面内存。
