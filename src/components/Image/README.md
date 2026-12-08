# 图片组件使用

全局注册名：`DmImageLoader`、`DmImageViewer`、`DmImagePreviewOverlay`。已有 `DmImagePreview` 保留历史接口。

```vue
<script setup lang="ts">
import { ref } from "vue";
import type { ImageSource } from "@/components/Image/types";
const visible = ref(false);
const index = ref(0);
const images: ImageSource[] = [
  {
    thumbnail: "/thumb.jpg",
    src: "/display.jpg",
    name: "photo.jpg",
  },
  "/another.jpg",
];
</script>

<template>
  <!-- 嵌入式查看器的父容器必须提供明确高度。 -->
  <div style="height: 600px">
    <DmImageViewer
      v-model:value="index"
      :data="images"
      load-strategy="preload"
    />
  </div>
  <DmImagePreviewOverlay
    v-model:visible="visible"
    :data="images"
    :index="index"
  >
    <template #right>图片业务信息</template>
  </DmImagePreviewOverlay>
</template>
```

`ImageLoader` 可单独使用 `:load="false"` 延迟请求，切换为 true 后启动。支持 `load` / `error` 事件；展示区域需由父级指定大小。`retainPrevious` 用于同一图片从展示图升级到原图时保留旧画面。

查看器默认 `loadStrategy="on-demand"`；`preload` 在当前图完成后预加载其他展示图。src 为原图地址，正文和下载均使用 src；原图按钮仅切换适应窗口与 100% 原始像素尺寸。thumbnail 可选，缺省回退 src，不改变过渡模式。跨域原图下载需要远端 CORS 许可，不向图片服务器发送平台鉴权头。
