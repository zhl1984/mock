<script setup lang="ts">
import { useI18n } from "vue-i18n";

type TagTone = "blue" | "green" | "neutral";

type DesignerTag =
  | { label: string; labelKey?: never; tone: TagTone }
  | { label?: never; labelKey: string; tone: TagTone };

interface AnnotationDesigner {
  key: "ct" | "point-cloud";
  titleKey: string;
  descriptionKey: string;
  tools: DesignerTag[];
  inputFormats: DesignerTag[];
  deliveryFormats: DesignerTag[];
}

const { t } = useI18n();

// 设计器由平台预置，本地数据仅负责还原当前只读展示内容。
const designers: AnnotationDesigner[] = [
  {
    key: "ct",
    titleKey: "developmentConfig.designer.items.ct.title",
    descriptionKey: "developmentConfig.designer.items.ct.description",
    tools: [
      { label: "BBox", tone: "blue" },
      { label: "Mask", tone: "blue" },
      {
        labelKey: "developmentConfig.designer.items.ct.moreTools",
        tone: "blue",
      },
    ],
    inputFormats: [{ label: "DICOM", tone: "neutral" }],
    deliveryFormats: [
      { label: "DICOM-SR", tone: "green" },
      { label: "COCO", tone: "green" },
    ],
  },
  {
    key: "point-cloud",
    titleKey: "developmentConfig.designer.items.pointCloud.title",
    descriptionKey: "developmentConfig.designer.items.pointCloud.description",
    tools: [
      {
        labelKey: "developmentConfig.designer.items.pointCloud.tool",
        tone: "blue",
      },
    ],
    inputFormats: [
      { label: "nuScenes", tone: "neutral" },
      { label: "KITTI", tone: "neutral" },
      {
        labelKey: "developmentConfig.designer.items.pointCloud.moreInputs",
        tone: "neutral",
      },
    ],
    deliveryFormats: [
      { label: "KITTI", tone: "green" },
      { label: "OpenLABEL", tone: "green" },
    ],
  },
];
</script>

<template>
  <section class="designer-panel" aria-labelledby="designer-panel-title">
    <!-- 区域标题明确当前设计器只允许查看。 -->
    <div class="designer-panel__heading">
      <h2 id="designer-panel-title">
        {{ t("developmentConfig.designer.title") }}
      </h2>
      <span class="designer-panel__readonly">
        {{ t("developmentConfig.designer.readonly") }}
      </span>
    </div>

    <div class="designer-panel__grid">
      <article
        v-for="designer in designers"
        :key="designer.key"
        class="designer-card"
      >
        <!-- 卡片上半区展示设计器定位和平台归属。 -->
        <div class="designer-card__header">
          <div class="designer-card__copy">
            <h3>{{ t(designer.titleKey) }}</h3>
            <p>{{ t(designer.descriptionKey) }}</p>
          </div>
          <span class="designer-card__preset">
            {{ t("developmentConfig.designer.platformPreset") }}
          </span>
        </div>

        <!-- 三列能力信息与原型顺序一致，标签颜色区分类别。 -->
        <dl class="designer-card__details">
          <div>
            <dt>{{ t("developmentConfig.designer.fields.supportedTools") }}</dt>
            <dd>
              <span
                v-for="tag in designer.tools"
                :key="tag.labelKey ?? tag.label"
                :class="['designer-tag', `designer-tag--${tag.tone}`]"
              >
                {{ tag.labelKey ? t(tag.labelKey) : tag.label }}
              </span>
            </dd>
          </div>
          <div>
            <dt>{{ t("developmentConfig.designer.fields.inputFormat") }}</dt>
            <dd>
              <span
                v-for="tag in designer.inputFormats"
                :key="tag.labelKey ?? tag.label"
                :class="['designer-tag', `designer-tag--${tag.tone}`]"
              >
                {{ tag.labelKey ? t(tag.labelKey) : tag.label }}
              </span>
            </dd>
          </div>
          <div>
            <dt>{{ t("developmentConfig.designer.fields.deliveryFormat") }}</dt>
            <dd>
              <span
                v-for="tag in designer.deliveryFormats"
                :key="tag.labelKey ?? tag.label"
                :class="['designer-tag', `designer-tag--${tag.tone}`]"
              >
                {{ tag.labelKey ? t(tag.labelKey) : tag.label }}
              </span>
            </dd>
          </div>
        </dl>
      </article>
    </div>
  </section>
</template>

<style scoped lang="less">
/* 标题与卡片之间保留紧凑的信息层级。 */
.designer-panel {
  display: grid;
  gap: 12px;
}

.designer-panel__heading {
  display: flex;
  gap: 10px;
  align-items: center;
}

.designer-panel__heading h2 {
  margin: 0;
  font-size: 0.16rem;
  line-height: 1.5;
}

.designer-panel__readonly,
.designer-card__preset {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 9px;
  border: 1px solid var(--dm-border-2);
  border-radius: 12px;
  background: var(--dm-bg-container);
  color: var(--dm-text-2);
  font-size: 0.12rem;
  white-space: nowrap;
}

/* 桌面端固定两列，确保两张设计器卡片等宽。 */
.designer-panel__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.designer-card {
  min-width: 0;
  padding: 20px;
  border: 1px solid var(--dm-border-2);
  border-radius: 0.08rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}

.designer-card__header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}

.designer-card__copy {
  min-width: 0;
}

.designer-card h3 {
  margin: 0;
  font-size: 0.16rem;
  line-height: 1.5;
}

.designer-card p {
  margin: 8px 0 0;
  color: var(--dm-text-3);
  line-height: 1.5;
}

/* 能力字段使用三等分网格，标签内容可在列内换行。 */
.designer-card__details {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin: 18px 0 0;
}

.designer-card__details dt {
  margin-bottom: 7px;
  color: var(--dm-text-3);
  font-size: 0.12rem;
}

.designer-card__details dd {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
}

.designer-tag {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 1px 9px;
  border-radius: 11px;
  font-size: 0.12rem;
  line-height: 18px;
  white-space: nowrap;
}

/* 标签色使用主题变量，兼容深浅主题。 */
.designer-tag--blue {
  background: var(--dm-info-bg);
  color: var(--dm-link);
}

.designer-tag--green {
  background: var(--dm-success-bg);
  color: var(--dm-success);
}

.designer-tag--neutral {
  background: var(--dm-border-2);
  color: var(--dm-text-2);
}

/* 中等宽度先压缩卡片内部字段，避免标签溢出。 */
@media (max-width: 1100px) {
  .designer-card__details {
    grid-template-columns: 1fr;
  }
}

/* 移动端切换为单列卡片，保持内容可读。 */
@media (max-width: 720px) {
  .designer-panel__grid {
    grid-template-columns: 1fr;
  }
}
</style>
