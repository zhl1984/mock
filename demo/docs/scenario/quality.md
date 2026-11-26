# 质检审核 · saveQualityIssue 等

场景打开质检面板，收集并校验意见；意见保存与审核结果是两步独立操作。查看模式不注册意见收集器。

## 打开与关闭

```js
const qualityFrame = client.createIframe(qualityUrl, {
  type: "qc",
  container: dialogContainer,
});
// 宿主弹窗关闭时必须注销，不只删除 DOM。
client.removeIframe(qualityFrame);
```

## 保存意见，再确认审核

联调 2D 对象批注时，用带后端 `annotationObjectId` 的已保存框新增一条意见，再次打开同一个框应回填已有正文和级别。修改保存应更新同一条问题；审核归档后可在历史中查看。

联调审核后的编辑入口时，通过或驳回成功应停在当前样本。点击「编辑」后检查 iframe URL 中的 `taskMode=QUALITY&itemMode=1&reviewCommentEdit=1`，再打开样本或对象批注。旧审核结果继续显示在历史中；保存以现有意见接口结果为准。

```js
try {
  // 先检查全部回执，再依次保存；中途失败不回滚已保存项。
  await client.saveQualityIssue();
  // 不会隐式收集或保存意见。
  await client.reviewSample({ reviewResult: "APPROVED" });
} catch (error) {
  console.error("质检流程未完成", error);
}
// 驳回时由业务提供 reason 和 feedbackType。
// await client.reviewSample({ reviewResult: "REJECTED", reason, feedbackType: "MUST_FIX" });
```

平台侧登记 quality-submit 返回单条正式 issue；Demo 简化意见不能直接持久化。本站所有 Demo 仅收集或输出审核参数，不调用上述写入方法。

## 自行编排业务，再调用 API

```js
/** 与内置聚合方法对应：先收集并校验全部问题，再顺序保存。 */
async function saveAndApprove() {
  const results = await client.collectData("quality-submit");
  // 是否允许无意见审核由业务决定，此示例要求先参与收集。
  if (!results.length) throw new Error("没有参与收集的质检面板");
  const invalid = results.find((result) => result.status === false);
  if (invalid) throw new Error(invalid.message || "质检校验失败");
  for (const result of results) {
    // data 必须是正式 issue，包含 issueLevel、description 等字段。
    await client.api.saveQualityIssue(taskId, result.data);
  }
  // 只有明确需要保存后审核的操作，才组合这两个步骤。
  await client.api.reviewSample(taskId, itemId, { reviewResult: "APPROVED" });
}
```

内置 saveQualityIssue 聚合收集、校验和逐条保存；reviewSample 只审核，不隐式保存意见。内置与手动编排方式任选。顺序保存失败会停止，已保存项不会回滚，重试策略由业务决定。

## 历史定位与查看

平台发送 ANNOTATION_ACTIVATE 定位，再通过 OPEN_QUALITY_VIEW 交由宿主打开只读详情。自定义消息不是 SDK 自动业务处理。

```js
// 合入已有 onMessage，不重复创建实例。
function handleMessage(message) {
  if (message.type !== "OPEN_QUALITY_VIEW" || !message.payload?.qcId) return;
  const url = new URL(qualityUrl, location.href);
  url.searchParams.set("mode", "view");
  url.searchParams.set("qcId", message.payload.qcId);
  if (qualityFrame) client.removeIframe(qualityFrame);
  qualityFrame = client.createIframe(url.href, {
    type: "qc",
    container: dialogContainer,
  });
}
```
