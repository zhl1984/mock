# 暂存提交 · saveAnnotations 等

这是业务聚合层：内置方法将收集、校验、数据合并和 API 请求串起来。可直接调用内置方法，也可以在场景中显式实现流程，最后调用同一个 client.api 接口。下面两种方式任选，不要连续执行而重复写入。

[接入测试工作台](./workbench.md#收集与真实调用边界)的通用按钮仅调用 collectData 并检查必要参与者，不调用下述真实写入聚合方法。它提示收集或校验结果，不代表已保存或已提交。

具身智能全局标签自行查询 GLOBAL 并回显，初始化不向场景发送 state；草稿收集允许未完成；提交按各组配置校验必填、类型、枚举及范围，失败不返回数据，成功返回 GLOBAL。联调时清空必填项，确认暂存成功、提交失败并展示字段错误，补齐后提交成功。属性由片段统一收集，避免重复。

```js
const results = await client.collectData("annotation-submit", {
  handshakeTimeout: 500,
  receiptTimeout: 10000,
});
```

| purpose           | 用途                     |
| ----------------- | ------------------------ |
| annotation-draft  | 暂存，允许未完成         |
| annotation-submit | 提交前校验               |
| quality-submit    | 校验并返回单条质检 issue |

purpose 是业务约定，消息 type 为 COLLECT_DATA。只有注册对应处理器的面板接受握手，未参与者不进入结果。

## 回执与失败

动作属性面板参与 `annotation-submit`，仅检查当前未同步的非法结束时间或帧数并返回 `valid=false` 与 `errors`，不重复返回 SEGMENT；片段列表仍负责收集 SEGMENT。`annotation-draft` 不增加属性面板校验，保存最后已同步到片段列表的内容。

```js
// 每个参与 iframe 返回一项。
{ status: true, message: "", data: { SEGMENT: [] }, iframeId: 0, platformType: "label" }
```

iframeId 为本轮登记序号，不能作为持久化身份。同类型多个窗口分别返回。status=false 仍作为回执返回；通信超时、销毁等抛异常并取消本批其他等待，不影响其他批次。

空数组表示没有参与者，不能视作保存成功。业务需检查必要面板缺席。标注面板的 data 只包含自己负责的 GLOBAL、FRAME 或 SEGMENT 分区，值必须是数组；质检 data 为单条正式 issue。本站简化对象与意见不用于真实写入。

## 暂存与提交推荐代码

```js
try {
  // 暂存允许未完成；面板仍应返回自己负责的分区数组。
  const saved = await client.saveAnnotations();
  if (saved !== true) throw new Error("暂存失败");
  // 提交单次收集并校验，保存成功后才推进样本状态。
  // 实际业务由用户选择暂存或提交，不连续执行这两种操作。
  // await client.submitAnnotations();
} catch (error) {
  console.error("标注操作未完成", error);
}
```

平台需登记 annotation-draft 与 annotation-submit 收集器，详见[平台侧收集](./platform/collection.md)。

## 自行编排业务，再调用 API

```js
/** 按分区合并面板快照，不转换旧字段，不补其他空分区。 */
async function submitByApi() {
  const results = await client.collectData("annotation-submit");
  // 自行编排可增加业务前置条件，防止必需面板缺席时空提交。
  if (!results.length) throw new Error("没有参与收集的业务面板");
  const invalid = results.find((result) => result.status === false);
  if (invalid) throw new Error(invalid.message || "校验未通过");
  const input = {};
  for (const type of ["GLOBAL", "FRAME", "SEGMENT"]) {
    const participants = results.filter((result) =>
      Object.hasOwn(result.data ?? {}, type),
    );
    if (!participants.length) continue;
    if (participants.some((result) => !Array.isArray(result.data[type]))) {
      throw new Error("Invalid annotation partition: " + type);
    }
    input[type] = participants.flatMap((result) => result.data[type]);
  }
  const saved = await client.api.saveAnnotations(taskId, itemId, input);
  if (saved !== true) throw new Error("保存失败，不提交样本");
  await client.api.submitSample(taskId, itemId);
}
```

暂存使用 annotation-draft，不检查完成状态、不调用 submitSample，但仍检查参与分区为数组。未返回的分区不写入，显式空数组保留清空语义。内置 submitAnnotations 单次收集、校验 status、保存严格成功后提交；必要面板是否存在由场景业务检查。保存与提交不是事务，提交失败不会回滚保存。上述真实写入代码仅供接入参考，本站 Demo 不执行。
