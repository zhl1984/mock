<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const pointCloudDesignerSrc = "/point-cloud-designer/index.html";
let previousDocumentTitle = "";

// 内嵌页面的标题不会更新浏览器标签，需要由管理端入口同步设置。
onMounted(() => {
  previousDocumentTitle = document.title;
  document.title = t("pointCloudDesigner.tabTitle");
});

// 返回管理端时恢复原有标题，避免影响其他页面。
onBeforeUnmount(() => {
  document.title = previousDocumentTitle;
});
</script>

<template>
  <iframe
    class="point-cloud-designer"
    :src="pointCloudDesignerSrc"
    :title="$t('navigation.menus.pointCloudDesigner')"
  />
</template>

<style scoped>
.point-cloud-designer {
  display: block;
  /* 跟随 PRD 宿主让出的区域缩放，保留同一个工作台窗口和编辑状态。 */
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
