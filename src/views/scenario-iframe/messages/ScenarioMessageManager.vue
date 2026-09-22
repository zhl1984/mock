<template>
  <slot :message-listeners="messageListeners" :message-props="messageProps" />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { DEFAULT_THEME, DEFAULT_LOCALE } from "@/constants/global";
import { setLocale } from "@/locales";
import { useThemeStore } from "@/stores/theme";
import utils from "@/utils";

import { PlatformMessageClient } from "./platform";
import type {
  ScenarioAnnotationsSyncPayload,
  ScenarioContext,
  ScenarioLayoutMessageEvent,
  ScenarioLayoutMessageProps,
  ScenarioPlatformType,
} from "../type";

interface ScenarioMessageManagerProps {
  platformType: ScenarioPlatformType;
  taskId?: string;
  messageEvents?: Record<string, ScenarioLayoutMessageEvent>;
}

const props = withDefaults(defineProps<ScenarioMessageManagerProps>(), {
  taskId: undefined,
  messageEvents: () => ({}),
});

const themeStore = useThemeStore();

const annotationInfo = ref<ScenarioAnnotationsSyncPayload | null>(null);

/** 向布局提供由场景下发消息转换得到的受控状态。 */
const messageProps = computed<ScenarioLayoutMessageProps>(() => ({
  annotationInfo: annotationInfo.value,
  taskId: props.taskId,
}));

const client = new PlatformMessageClient({
  type: props.platformType,
  onAnnotationsSync: handleAnnotationsSync,
  onContextChange: handleContextChange,
});

/** 完整保留动作、当前标注和全量列表，由各场景布局决定如何处理。 */
function handleAnnotationsSync(payload: ScenarioAnnotationsSyncPayload) {
  annotationInfo.value = payload;
}

/** 处理场景统一下发的主题与国际化上下文。 */
function handleContextChange(value: ScenarioContext) {
  themeStore.setRuntimeThemeMode(value?.theme ?? DEFAULT_THEME);
  setLocale(value?.locale ?? DEFAULT_LOCALE);
}

/** 将布局状态转换为独立数据快照，再发送给注册项指定的业务目标。 */
function postLayoutEvent(event: ScenarioLayoutMessageEvent, payload: unknown) {
  const options = event.target ? { target: event.target } : undefined;
  // 浅拷贝及顶层 toRaw 都无法清除嵌套 Proxy；业务对象需深拷贝后才能 postMessage。
  const snapshot = utils.cloneDeep(payload);
  // 只有显式声明需要回执的业务事件才挂起 Promise。
  if (event.request) return client.request(event.type, snapshot, options);
  return client.post(event.type, snapshot, options);
}

/** 为注册项声明的布局事件生成 Vue 监听器，未声明事件不参与跨 iframe 通信。 */
const messageListeners = computed<Record<string, (payload: unknown) => void>>(
  () =>
    Object.fromEntries(
      Object.entries(props.messageEvents).map(([eventName, event]) => [
        eventName,
        (payload: unknown) => postLayoutEvent(event, payload),
      ]),
    ),
);

/** 组件挂载后开始接收顶级场景窗口消息。 */
onMounted(() => {
  client.init();
});

/** 页面离开时释放监听器和未完成的异步回执。 */
onBeforeUnmount(() => client.destroy());
</script>
