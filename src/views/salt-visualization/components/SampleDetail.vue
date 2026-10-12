<script setup lang="ts">
import { computed } from "vue";
import text from "@/locales/messages/salt";
import { dimensions, type ClipSample, type RoundSnapshot } from "../model";
const props = defineProps<{
  sample: ClipSample;
  snapshot: RoundSnapshot;
  covered: boolean;
  compact?: boolean;
}>();
const record = computed(() => props.snapshot.samples[props.sample.id]!);
</script>
<template>
  <div class="salt-detail" :class="{ 'sd-compact': compact }">
    <div class="sd-preview">
      <img :src="sample.thumbnailUrl" :alt="text.preview" />
    </div>
    <div class="sd-body">
      <div class="sd-title">
        <strong>{{ sample.id }}</strong>
      </div>
      <section class="sd-section sd-card">
        <h3>样本描述</h3>
        <p>{{ sample.description }}</p>
      </section>
      <section class="sd-section sd-card">
        <h3>样本标签</h3>
        <div class="sd-label-grid">
          <div v-for="d in dimensions" :key="d.key" class="sd-label-item">
            <span class="sd-label-name">{{ d.label }}</span>
            <span class="sd-label-value">{{ sample[d.key] }}</span>
          </div>
        </div>
      </section>
      <section class="sd-section sd-card">
        <h3>选样信息</h3>
        <div class="sd-selection-summary">
          <section class="sd-section">
            <h4>选样状态</h4>
            <b :class="{ 'sd-covered': covered }">{{
              covered ? text.covered : text.uncovered
            }}</b>
          </section>
          <section class="sd-section sd-reason">
            <h4>选样依据</h4>
            <strong>{{
              record.reasons.length
                ? record.reasons.join(" · ")
                : text.notSelected
            }}</strong>
          </section>
        </div>
      </section>
    </div>
  </div>
</template>
<style scoped>
.salt-detail {
  display: flex;
  gap: 16px;
  min-width: 0;
  color: var(--salt-text);
  font-size: 0.12rem;
}
.sd-preview {
  position: relative;
  width: 200px;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: 5px;
  background: var(--salt-bg);
}
.sd-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.sd-body {
  min-width: 0;
  flex: 1;
}
.sd-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.sd-title strong {
  font-family: monospace;
  color: var(--salt-text);
  font-size: 0.14rem;
}
.sd-round {
  color: var(--salt-blue);
  border: 1px solid #1677ff44;
  padding: 0 6px;
  border-radius: 3px;
}
.sd-body p {
  margin: 8px 0;
  color: var(--salt-muted);
  line-height: 1.7;
}
.sd-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.sd-status {
  margin-top: 12px;
}
.sd-tags span {
  background: #e5edf8;
  padding: 5px 10px;
  border-radius: 999px;
  color: #405570;
}
.sd-metrics {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  color: var(--salt-muted);
}
.sd-metrics b {
  font-weight: 500;
  color: var(--salt-text);
}
.sd-metrics .sd-covered {
  color: var(--salt-green);
}
.sd-reason {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  color: var(--salt-muted);
}
.sd-reason strong {
  font-weight: 400;
  color: var(--salt-orange);
}
.sd-compact {
  flex-direction: column;
  gap: 10px;
}
.sd-compact .sd-preview {
  width: 100%;
  height: 112px;
}
.sd-compact .sd-body p {
  font-size: 0.12rem;
  line-height: 1.5;
}
.sd-compact .sd-reason {
  margin-top: 7px;
}
.sd-section {
  margin-top: 20px;
}
.sd-section h3 {
  margin: 0 0 8px;
  font-size: 0.13rem;
  font-weight: 500;
  color: var(--salt-text);
}
.sd-section b {
  font-weight: 500;
}
.sd-section .sd-covered {
  color: var(--salt-green);
}
.sd-compact .sd-section p {
  line-height: 1.8;
  margin: 0 0 16px;
}
.sd-compact .sd-reason {
  margin-top: 20px;
}
.sd-compact {
  gap: 16px;
}
.sd-section {
  margin-top: 24px;
}
.sd-section h3 {
  margin-bottom: 10px;
  line-height: 1.5;
}
.sd-compact .sd-section p {
  margin-bottom: 20px;
  line-height: 1.9;
}
.sd-tags {
  gap: 8px;
}
.sd-selection-summary {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 24px;
  margin-top: 12px;
}
.sd-selection-summary .sd-section {
  margin: 0;
  line-height: 1.8;
}
.sd-selection-summary .sd-reason {
  display: block;
}
.sd-body > .sd-card {
  margin-top: 12px;
  padding: 14px;
  border-radius: 2px;
  background: var(--salt-stat-bg);
}
.sd-compact .sd-card p {
  margin: 0;
}
.sd-label-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}
.sd-label-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.sd-label-name {
  flex: 0 0 4em;
  font-size: 0.12rem;
  line-height: 24px;
  color: var(--salt-muted);
  white-space: nowrap;
}
.sd-label-value {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 24px;
  min-width: 40px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 0.12rem;
  line-height: 1;
  background: #e5edf8;
  color: #405570;
  white-space: nowrap;
}
.sd-selection-summary h4 {
  margin: 0 0 8px;
  color: var(--salt-muted);
  font-size: 0.12rem;
  font-weight: 400;
}
</style>
