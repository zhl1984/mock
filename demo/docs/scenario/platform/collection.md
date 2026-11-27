# 数据收集与握手 · registerCollector

由业务面板声明参与用途。管理器负责 COLLECT_DATA 握手与结果序列化，业务处理器决定 status/message/data。

annotation-draft、annotation-submit、quality-submit 是收集 purpose，不是独立消息 type。草稿允许未完成，提交需业务校验；配置未就绪仍应返回失败。按数据归属注册 collector，避免 object 与 property 重复收集同一份表单。

具身审核的 `qc`、`qc-history` 和 `sample-comment` 不注册收集器；样本弹窗直接保存问题，流程见[具身审核接入](../quality.md#具身智能审核面板)。

```ts
const stopDraft = props.registerCollector?.("annotation-draft", () => ({
  status: true,
  message: "",
  data: serializeBusinessPartition(),
}));
const stopSubmit = props.registerCollector?.("annotation-submit", () => {
  const error = validateBusinessForm();
  return error
    ? { status: false, message: error, data: undefined }
    : { status: true, message: "", data: serializeBusinessPartition() };
});
onBeforeUnmount(() => {
  stopDraft?.();
  stopSubmit?.();
});
```

serializeBusinessPartition 与 validateBusinessForm 由接入项目提供。正式标注便捷方法期望 data.GLOBAL / data.FRAME / data.SEGMENT，质检期望每个参与者 data 为单条接口 issue。

查看模式不注册写入收集器；未注册用途的面板不参与，不返回假成功。返回值必须可结构化克隆，不能包含 DOM、函数或响应式代理。

## 握手与结果的完整过程

1. 场景 collectData(purpose) 向已登记的平台发送 COLLECT_DATA。
2. 底层 SDK 检查该用途是否有 collector：有则回复握手接受，没有则不参与本轮结果。
3. 接受后调用业务 collector，支持同步或异步结果；layout 返回 status、message、data。
4. 管理器转换业务数据快照，SDK 发送最终回执，场景获得各参与者结果。

握手接受只代表愿意参与，不代表业务校验成功。status=false 是业务失败回执；通信超时、销毁等是异常，两者不能混为一谈。layout 不手动发送 RECEIPT_HANDSHAKE 或 RECEIPT_RESULT，也不初始化 PlatformMessageClient。

```ts
// 质检 layout 同样使用管理器注入的能力。
const stopQuality = props.registerCollector?.("quality-submit", () => ({
  status: true,
  message: "",
  data: serializeQualityIssue(), // 必须是符合正式接口契约的单条 issue。
}));
onBeforeUnmount(() => stopQuality?.());
```

## 自定义收集数据

purpose 可以是双方约定的业务字符串，不限于标注和质检。以下约定 custom-panel-summary，属性面板提供备注，场景主动收集。自定义 data 不要求 frames，但双方必须约定一致的字段结构。

### 平台 layout 注册

```ts
// property layout 的 script setup：复用管理器传入的能力。
import { onBeforeUnmount, ref } from "vue";
import type { ScenarioLayoutMessageProps } from "@/views/scenario-iframe/type";
const props = defineProps<ScenarioLayoutMessageProps>();
// 实际页面通过表单维护该状态。
const note = ref("");
const stopSummary = props.registerCollector?.("custom-panel-summary", () => {
  const value = note.value.trim();
  // 接受握手不代表校验通过，缺少内容时返回业务失败。
  if (!value) return { status: false, message: "请填写备注" };
  return {
    status: true,
    message: "",
    data: { note: value }, // 普通业务快照，不返回 ref 本身。
  };
});
onBeforeUnmount(() => stopSummary?.());
```

收集器在 setup 阶段注册后等待调用，无需 onMounted 发消息或手写握手回复。

### 场景主动收集

```js
// 场景已通过 createIframe 登记并加载属性面板。
// 将该函数绑定到场景的收集按钮或自己的业务操作。
async function handleCollectSummary() {
  try {
    const results = await client.collectData("custom-panel-summary", {
      handshakeTimeout: 500,
      receiptTimeout: 10000,
    });
    // 未注册该用途的面板不参与，空数组不代表业务成功。
    if (!results.length) throw new Error("没有面板参与备注收集");
    const summaries = results.map((result) => {
      if (result.status !== true) {
        throw new Error(result.message || "面板校验失败");
      }
      // 即使 status 成功，也按自定义契约校验业务字段。
      if (typeof result.data?.note !== "string") {
        throw new Error("备注数据格式不正确");
      }
      return {
        platformType: result.platformType,
        iframeId: result.iframeId,
        note: result.data.note,
      };
    });
    console.log("自定义收集结果", summaries);
    // 如何使用结果由业务决定，collectData 不会自动保存。
  } catch (error) {
    // 业务失败、通信超时及销毁异常由场景统一反馈。
    console.error("备注收集未完成", error);
  }
}
```

collectData 询问全部已登记面板，只有注册相同 purpose 的面板参与；同类型多个窗口各返回一项。iframeId 只用于区分本轮参与者，不作为持久化身份。需要特定面板时，业务还应检查结果是否包含所需 platformType。
