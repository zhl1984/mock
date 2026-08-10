<script setup lang="ts">
/**
 * 描述右侧标签详情区域的静态占位卡片，暂不承载具体标签或属性业务数据。
 */
interface PlaceholderPropertyCard {
  id: number;
}

// 使用固定数量的空卡片稳定详情面板高度，后续接入真实属性时可替换为接口数据。
const placeholderPropertyCards: readonly PlaceholderPropertyCard[] = [
  { id: 1 },
  { id: 2 },
  { id: 3 },
  { id: 4 },
  { id: 5 },
];
</script>

<template>
  <a-card :bordered="false" class="label-detail-panel">
    <div class="ldp-header flex-between gap-16">
      <div class="ldp-title-group flex items-center gap-12">
        <div class="ldp-title-placeholder" aria-hidden="true" />
        <div class="ldp-badge-placeholder" aria-hidden="true" />
      </div>

      <a-button disabled aria-label="detail tools" class="ldp-tool-button">
        <span class="ldp-tool-icon" aria-hidden="true" />
        <span class="ldp-tool-text" aria-hidden="true" />
      </a-button>
    </div>

    <div class="ldp-description-placeholder" aria-hidden="true" />

    <div class="ldp-section-header flex-between gap-12">
      <div class="ldp-section-title-placeholder" aria-hidden="true" />
      <a-button disabled aria-label="add property" class="ldp-add-button">
        <span class="ldp-add-icon" aria-hidden="true">+</span>
        <span class="ldp-add-text" aria-hidden="true" />
      </a-button>
    </div>

    <div class="ldp-properties" aria-hidden="true">
      <div
        v-for="card in placeholderPropertyCards"
        :key="card.id"
        class="ldp-property-card"
      >
        <div class="ldp-property-heading flex items-center gap-8">
          <div class="ldp-property-name-placeholder" />
          <div class="ldp-property-chip-placeholder" />
          <div
            class="ldp-property-chip-placeholder ldp-property-chip-placeholder--required"
          />
        </div>
        <div class="ldp-property-line-placeholder" />
        <div
          class="ldp-property-line-placeholder ldp-property-line-placeholder--short"
        />
        <div class="ldp-property-actions flex gap-8">
          <span class="ldp-action-placeholder" />
          <span class="ldp-action-placeholder" />
        </div>
      </div>
    </div>
  </a-card>
</template>

<style scoped lang="less">
.label-detail-panel {
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);

  :deep(.ant-card-body) {
    display: flex;
    height: 100%;
    min-height: 0;
    flex-direction: column;
    padding: 20px;
  }

  .ldp-header {
    min-height: 40px;
  }

  .ldp-title-group {
    min-width: 0;
  }

  .ldp-title-placeholder {
    width: 112px;
    height: 20px;
    border-radius: 4px;
    background: var(--dm-fill-2);
  }

  .ldp-badge-placeholder {
    width: 96px;
    height: 24px;
    border-radius: 6px;
    background: var(--dm-fill-3);
  }

  .ldp-tool-button,
  .ldp-add-button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .ldp-tool-icon {
    width: 12px;
    height: 12px;
    border: 1px solid var(--dm-text-3);
    border-radius: 50%;
    opacity: 0.7;
  }

  .ldp-tool-text {
    width: 28px;
    height: 12px;
    border-radius: 3px;
    background: var(--dm-fill-3);
  }

  .ldp-description-placeholder {
    width: 72%;
    max-width: 360px;
    height: 14px;
    margin-top: 14px;
    border-radius: 3px;
    background: var(--dm-fill-3);
  }

  .ldp-section-header {
    margin-top: 28px;
    min-height: 32px;
  }

  .ldp-section-title-placeholder {
    width: 88px;
    height: 16px;
    border-radius: 3px;
    background: var(--dm-fill-2);
  }

  .ldp-add-button {
    min-width: 72px;
    justify-content: center;
  }

  .ldp-add-icon {
    color: var(--dm-text-3);
    font-size: 18px;
    line-height: 1;
  }

  .ldp-add-text {
    width: 32px;
    height: 12px;
    border-radius: 3px;
    background: var(--dm-fill-3);
  }

  .ldp-properties {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    margin-top: 12px;
    overflow: hidden;
  }

  .ldp-property-card {
    position: relative;
    min-height: 88px;
    padding: 16px;
    border: 1px solid var(--dm-border-2);
    border-radius: 8px;
    background: var(--dm-bg-container);
  }

  .ldp-property-heading {
    min-height: 18px;
  }

  .ldp-property-name-placeholder {
    width: 72px;
    height: 14px;
    border-radius: 3px;
    background: var(--dm-fill-2);
  }

  .ldp-property-chip-placeholder {
    width: 34px;
    height: 18px;
    border-radius: 9px;
    background: var(--dm-fill-3);

    &--required {
      width: 38px;
      background: var(--dm-primary-bg);
    }
  }

  .ldp-property-line-placeholder {
    width: 70%;
    height: 12px;
    margin-top: 10px;
    border-radius: 3px;
    background: var(--dm-fill-3);

    &--short {
      width: 48%;
      margin-top: 8px;
    }
  }

  .ldp-property-actions {
    position: absolute;
    top: 14px;
    right: 14px;
  }

  .ldp-action-placeholder {
    display: block;
    width: 30px;
    height: 30px;
    border: 1px solid var(--dm-border-2);
    border-radius: 6px;
    background: var(--dm-fill-1);
  }
}
</style>
