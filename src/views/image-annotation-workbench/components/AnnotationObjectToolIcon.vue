<script setup lang="ts">
import { computed } from "vue";
import { TagOutlined } from "@ant-design/icons-vue";
import rectangle from "../../../assets/image-annotation-tools/rectangle.png";
import cuboid from "../../../assets/image-annotation-tools/cuboid.png";
import polygon from "../../../assets/image-annotation-tools/polygon.png";
import line from "../../../assets/image-annotation-tools/line.png";
import skeleton from "../../../assets/image-annotation-tools/skeleton-point.png";
import point from "../../../assets/image-annotation-tools/point.png";
import mask from "../../../assets/image-annotation-tools/brush.svg";
import type { ImageAnnotationShape } from "../types";

const props = defineProps<{
  shape?: ImageAnnotationShape;
  color?: string;
  globalTag?: boolean;
}>();
// 工具资源与工具栏相同，遮罩只取轮廓，始终沿用模板标签颜色。
const icons: Record<ImageAnnotationShape, string> = {
  rectangle,
  cuboid,
  polygon,
  line,
  skeleton,
  point,
  mask,
};
const iconStyle = computed(() => ({
  color: props.color ?? "var(--dm-primary)",
  "--aoti-mask": `url("${icons[props.shape ?? "rectangle"]}")`,
}));
</script>

<template>
  <span
    class="annotation-object-tool-icon"
    :style="iconStyle"
    aria-hidden="true"
  >
    <TagOutlined v-if="globalTag" />
    <span v-else class="aoti-shape" />
  </span>
</template>

<style scoped>
.annotation-object-tool-icon {
  display: grid;
  flex: 0 0 18px;
  width: 18px;
  height: 18px;
  place-items: center;
  font-size: 18px;
}
.aoti-shape {
  width: 100%;
  height: 100%;
  background: currentColor;
  mask: var(--aoti-mask) center / contain no-repeat;
  -webkit-mask: var(--aoti-mask) center / contain no-repeat;
}
</style>
