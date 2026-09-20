<template>
  <slot :message-listeners="messageListeners" :message-props="messageProps" />
</template>

<script setup lang="ts">
import {
  camelize,
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  toHandlerKey,
} from "vue";

import { PlatformMessageClient } from "./platform";
import type {
  ScenarioAnnotation,
  ScenarioContext,
  ScenarioLayoutMessageEvent,
  ScenarioLayoutMessageProps,
  ScenarioPlatformType,
} from "../type";

interface ScenarioMessageManagerProps {
  platformType: ScenarioPlatformType;
  messageEvents?: Record<string, ScenarioLayoutMessageEvent>;
}

const props = withDefaults(defineProps<ScenarioMessageManagerProps>(), {
  messageEvents: () => ({}),
});

const annotations = ref<ScenarioAnnotation[]>([]);
const context = ref<ScenarioContext>();
const collectRequest = ref<ScenarioLayoutMessageProps["collectRequest"]>();

/** 向布局提供由场景下发消息转换得到的受控状态。 */
const messageProps = computed<ScenarioLayoutMessageProps>(() => ({
  annotations: annotations.value,
  context: context.value,
  collectRequest: collectRequest.value,
}));

const client = new PlatformMessageClient({
  type: props.platformType,
  onAnnotationAdd: handleAnnotationAdd,
  onAnnotationsSync: handleAnnotationsSync,
  onContextChange: handleContextChange,
  onCollectRequest: handleCollectRequest,
});

/** 将新标注追加到布局可消费的标注状态。 */
function handleAnnotationAdd(annotation: ScenarioAnnotation) {
  annotations.value = [...annotations.value, annotation];
}

/** 使用场景全量快照替换布局可消费的标注状态。 */
function handleAnnotationsSync(payload: {
  annotations?: ScenarioAnnotation[];
}) {
  annotations.value = payload.annotations ?? [];
}

/** 缓存场景统一下发的主题与国际化上下文。 */
function handleContextChange(value: ScenarioContext) {
  context.value = value;
}

/** 缓存当前保存或提交收集请求，交由布局决定返回的数据。 */
function handleCollectRequest(value: { mode: "save" | "submit" }) {
  collectRequest.value = value;
}

/** 将布局 emit 的 payload 发送给注册项指定的业务目标。 */
function postLayoutEvent(event: ScenarioLayoutMessageEvent, payload: unknown) {
  const options = event.target ? { target: event.target } : undefined;
  // 只有显式声明需要回执的业务事件才挂起 Promise。
  if (event.request) return client.request(event.type, payload, options);
  return client.post(event.type, payload, options);
}

/** 为注册项声明的布局事件生成 Vue 监听器，未声明事件不参与跨 iframe 通信。 */
const messageListeners = computed<Record<string, (payload: unknown) => void>>(
  () =>
    Object.fromEntries(
      Object.entries(props.messageEvents).map(([eventName, event]) => [
        toHandlerKey(camelize(eventName)),
        (payload: unknown) => postLayoutEvent(event, payload),
      ]),
    ),
);

/** 组件挂载后开始接收顶级场景窗口消息。 */
onMounted(() => client.init());

/** 页面离开时释放监听器和未完成的异步回执。 */
onBeforeUnmount(() => client.destroy());
</script>
