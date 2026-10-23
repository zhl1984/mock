<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message, Tooltip } from "ant-design-vue";
import {
  QuestionCircleOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
} from "@ant-design/icons-vue";
import AnnotationHelpPanel from "./AnnotationHelpPanel.vue";

defineProps<{ light: boolean }>();
const emit = defineEmits<{ helpOpenChange: [open: boolean] }>();
const { t } = useI18n();
const helpOpen = ref(false);
// 帮助打开期间暂停工作台工具快捷键，避免阅读或搜索时切换工具。
watch(helpOpen, (open) => emit("helpOpenChange", open));
const fullscreen = ref(false);
const switching = ref(false);
const fullscreenLabel = computed(() =>
  t(
    fullscreen.value
      ? "imageAnnotationHelp.exitFullscreen"
      : "imageAnnotationHelp.enterFullscreen",
  ),
);

/** 使用浏览器真实状态，兼容Esc或浏览器菜单退出全屏。 */
function syncFullscreen(): void {
  fullscreen.value = Boolean(document.fullscreenElement);
}

/** 全屏整个文档，让弹窗和消息浮层在全屏下也可访问。 */
async function handleFullscreen(): Promise<void> {
  if (switching.value) return;
  // 老浏览器缺少API时提供反馈，不将图标切换成虚假的全屏状态。
  if (!document.documentElement.requestFullscreen || !document.exitFullscreen) {
    message.warning(t("imageAnnotationHelp.fullscreenUnavailable"));
    return;
  }
  switching.value = true;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
    syncFullscreen();
  } catch {
    // 权限或浏览器限制不能影响画布、时间轴或帮助面板。
    message.warning(t("imageAnnotationHelp.fullscreenFailed"));
  } finally {
    switching.value = false;
  }
}

onMounted(() => {
  syncFullscreen();
  document.addEventListener("fullscreenchange", syncFullscreen);
});
onBeforeUnmount(() => {
  document.removeEventListener("fullscreenchange", syncFullscreen);
});
</script>

<template>
  <div class="annotation-workbench-tools" :class="{ 'awt--light': light }">
    <Tooltip :title="t('imageAnnotationHelp.title')">
      <button
        type="button"
        class="awt-button font-md"
        :aria-label="t('imageAnnotationHelp.title')"
        :aria-expanded="helpOpen"
        aria-haspopup="dialog"
        @click="helpOpen = true"
      >
        <QuestionCircleOutlined />
      </button>
    </Tooltip>
    <Tooltip :title="fullscreenLabel">
      <button
        type="button"
        class="awt-button font-md"
        :aria-label="fullscreenLabel"
        :disabled="switching"
        @click="handleFullscreen"
      >
        <FullscreenExitOutlined v-if="fullscreen" /><FullscreenOutlined
          v-else
        />
      </button>
    </Tooltip>
    <AnnotationHelpPanel
      :open="helpOpen"
      :light="light"
      @close="helpOpen = false"
    />
  </div>
</template>

<style scoped>
/* 尺寸沿用主题按钮；灰阶配色避免引入第二套强调色。 */
.annotation-workbench-tools {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.awt-button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 1px solid #4b5059;
  border-radius: 4px;
  background: #30343a;
  color: #f0f0f0;
  cursor: pointer;
}
.awt--light .awt-button {
  border-color: var(--dm-border);
  background: #fff;
  color: #595959;
}
.awt-button:hover,
.awt-button:focus-visible {
  border-color: var(--dm-primary);
  color: var(--dm-primary);
}
.awt-button:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
