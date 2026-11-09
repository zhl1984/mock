<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from "vue";
import {
  panelUrlPrefix,
  platformOptions,
  readPanelUrl,
} from "./panelValidation";
import type { PanelType, ScenarioClient } from "./sdk";
import { useValidationDraft } from "./useValidationDraft";

const props = defineProps<{
  id: number;
  initialPlatform?: PanelType;
  client?: ScenarioClient;
  busy: boolean;
}>();
const emit = defineEmits<{
  remove: [];
  record: [title: string, data: unknown];
  register: [frame: HTMLIFrameElement, added: boolean];
}>();
const platform = ref<PanelType>(props.initialPlatform ?? "label");
const url = ref("");
useValidationDraft(`panel-${props.id}`, { platform, url });
const host = ref<HTMLElement>();
const error = ref("");
const status = ref("未加载");
// DOM 与 SDK 实例使用浅引用，避免代理窗口对象。
const frame = shallowRef<HTMLIFrameElement>();

/** 注销真实 SDK 登记并移除观察对象，替换、移除和离页共用。 */
function disposeFrame() {
  if (!frame.value) return;
  frame.value.onload = null;
  emit("register", frame.value, false);
  props.client?.removeIframe(frame.value);
  frame.value = undefined;
}

/** 校验通过后才替换旧窗口，非法草稿不影响当前面板。 */
function handleLoad() {
  if (!props.client || !host.value || props.busy) return;
  error.value = "";
  try {
    const src = readPanelUrl(url.value, location.href);
    disposeFrame();
    status.value = "等待页面加载";
    const created = props.client.createIframe(src, {
      type: platform.value,
      container: host.value,
      title: `验证面板 ${props.id} · ${platform.value}`,
    });
    frame.value = created;
    // modal 的 SDK 默认隐藏策略用于正式弹窗；验证卡片始终可见。
    if (platform.value === "modal") {
      created.style.opacity = "1";
      created.style.pointerEvents = "auto";
    }
    created.onload = () => {
      status.value = "页面已加载（业务就绪请查看消息）";
    };
    emit("register", created, true);
    emit("record", "创建面板", {
      id: props.id,
      platform: platform.value,
      url: src,
    });
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
    emit("record", "面板加载失败", error.value);
  }
}
onBeforeUnmount(disposeFrame);
</script>

<template>
  <a-card class="validation-panel" :title="`验证面板 ${id}`" size="small">
    <template #extra
      ><a-button :disabled="busy" @click="emit('remove')"
        >移除面板</a-button
      ></template
    >
    <a-form layout="vertical" size="middle">
      <a-form-item label="platform 通信身份" required>
        <a-select
          v-model:value="platform"
          :options="platformOptions"
          :disabled="busy"
        />
      </a-form-item>
      <a-form-item
        label="面板 URL"
        required
        :validate-status="error ? 'error' : undefined"
        :help="
          error || '仅填写后续场景、任务、样本路径及 query 参数，前缀已固定。'
        "
      >
        <a-input
          v-model:value="url"
          :disabled="busy"
          :addon-before="panelUrlPrefix"
          aria-label="面板 URL 后缀"
          placeholder="embodied/1172/13572?layoutId=…"
        />
      </a-form-item>
      <a-button
        type="primary"
        :disabled="!client || busy"
        @click="handleLoad"
        >{{ frame ? "替换 / 重新加载" : "加载面板" }}</a-button
      >
      <p class="vp-status">{{ status }}</p>
    </a-form>
    <div ref="host" class="vp-host"></div>
  </a-card>
</template>

<style scoped>
.validation-panel {
  min-width: 0;
}
.vp-status {
  color: var(--vp-c-text-2);
}
.vp-host {
  min-height: 360px;
}
.vp-host :deep(iframe) {
  width: 100%;
  height: 420px;
  border: 0;
  display: block;
  background: var(--vp-c-bg);
}
</style>
