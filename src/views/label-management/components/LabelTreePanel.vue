<script setup lang="ts">
/** 标签树占位行仅用于稳定静态骨架高度，不承载业务数据。 */
interface PlaceholderTreeRow {
  id: number;
  level: number;
}

const placeholderRows: readonly PlaceholderTreeRow[] = [
  { id: 1, level: 0 },
  { id: 2, level: 0 },
  { id: 3, level: 0 },
  { id: 4, level: 1 },
];
</script>

<template>
  <a-card :bordered="false" class="label-tree-panel">
    <div class="ltp-header flex-between gap-12">
      <div class="ltp-heading">
        <div class="ltp-title-placeholder" aria-hidden="true" />
        <div class="ltp-subtitle-placeholder" aria-hidden="true" />
      </div>

      <div class="ltp-actions flex gap-8" aria-hidden="true">
        <a-button disabled>
          <template #icon>
            <span class="ltp-icon-placeholder">+</span>
          </template>
        </a-button>
        <a-button disabled>
          <template #icon>
            <span class="ltp-icon-placeholder">+</span>
          </template>
        </a-button>
      </div>
    </div>

    <div class="ltp-search-row">
      <a-input disabled aria-label="" class="ltp-search">
        <template #prefix>
          <span class="ltp-search-icon" aria-hidden="true" />
        </template>
      </a-input>
    </div>

    <div class="ltp-tree" aria-hidden="true">
      <div
        v-for="row in placeholderRows"
        :key="row.id"
        class="ltp-tree-row"
        :class="{ 'ltp-tree-row--nested': row.level > 0 }"
      >
        <span class="ltp-chevron-placeholder" />
        <span class="ltp-folder-placeholder" />
        <span class="ltp-text-placeholder" />
        <span class="ltp-count-placeholder" />
      </div>
    </div>
  </a-card>
</template>

<style scoped lang="less">
.label-tree-panel {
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

  .ltp-header {
    min-height: 48px;
  }

  .ltp-heading {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ltp-title-placeholder {
    width: 88px;
    height: 18px;
    border-radius: 4px;
    background: var(--dm-fill-2);
  }

  .ltp-subtitle-placeholder {
    width: 64px;
    height: 12px;
    border-radius: 3px;
    background: var(--dm-fill-3);
  }

  .ltp-actions :deep(.ant-btn) {
    width: 42px;
    padding: 0;
  }

  .ltp-icon-placeholder {
    color: var(--dm-text-3);
    font-size: 18px;
    line-height: 1;
  }

  .ltp-search-row {
    margin-top: 16px;
  }

  .ltp-search {
    width: 100%;
  }

  .ltp-search-icon {
    display: inline-block;
    width: 12px;
    height: 12px;
    border: 2px solid var(--dm-text-3);
    border-radius: 50%;
    opacity: 0.55;
    position: relative;

    &::after {
      position: absolute;
      right: -5px;
      bottom: -3px;
      width: 6px;
      height: 2px;
      border-radius: 1px;
      background: var(--dm-text-3);
      content: "";
      transform: rotate(45deg);
    }
  }

  .ltp-tree {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
    overflow: hidden;
  }

  .ltp-tree-row {
    display: flex;
    align-items: center;
    min-height: 52px;
    gap: 10px;
    padding: 0 12px 0 4px;
    border: 1px solid transparent;
    border-radius: 8px;

    &--nested {
      margin-left: 24px;
    }
  }

  .ltp-chevron-placeholder {
    width: 12px;
    height: 12px;
  }

  .ltp-folder-placeholder {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: var(--dm-primary-bg);
  }

  .ltp-text-placeholder {
    width: 45%;
    max-width: 220px;
    height: 14px;
    border-radius: 3px;
    background: var(--dm-fill-2);
  }

  .ltp-count-placeholder {
    width: 28px;
    height: 12px;
    margin-left: auto;
    border-radius: 3px;
    background: var(--dm-fill-3);
  }
}
</style>
