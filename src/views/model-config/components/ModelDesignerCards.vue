<script setup lang="ts">
import { ref, watch, type Component } from "vue";
import {
  CloudOutlined,
  MedicineBoxOutlined,
  PictureOutlined,
} from "@ant-design/icons-vue";
import { CONNECT_MODEL_DESIGNER_OPTIONS } from "../designer-options";

const props = withDefaults(
  defineProps<{ disabled?: boolean; modelValue: string[] }>(),
  { disabled: false },
);
const emit = defineEmits<{
  (event: "update:modelValue", value: string[]): void;
}>();
const selectedDesigners = ref([...props.modelValue]);

watch(
  () => props.modelValue,
  (value) => {
    selectedDesigners.value = [...value];
  },
);

const designerIcons: Record<string, Component> = {
  "image-2d": PictureOutlined,
  "point-cloud-3d": CloudOutlined,
  ct: MedicineBoxOutlined,
};

function toggleDesigner(value: string): void {
  if (props.disabled) return;
  const next = [...selectedDesigners.value];
  const index = next.indexOf(value);
  if (index >= 0) next.splice(index, 1);
  else next.push(value);
  selectedDesigners.value = next;
  emit("update:modelValue", next);
}
</script>

<template>
  <div class="designer-card-grid">
    <button
      v-for="option in CONNECT_MODEL_DESIGNER_OPTIONS"
      :key="option.value"
      type="button"
      class="designer-card"
      :class="{ 'is-selected': selectedDesigners.includes(option.value) }"
      :aria-pressed="selectedDesigners.includes(option.value)"
      :data-designer="option.value"
      :disabled="disabled"
      @click="toggleDesigner(option.value)"
    >
      <span class="designer-card__icon">
        <component :is="designerIcons[option.value]" />
      </span>
      <span class="designer-card__label designer-card__label--centered">
        {{ option.label }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.designer-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, 200px);
  gap: 0;
  width: 100%;
  max-width: 800px;
}
.designer-card {
  display: flex;
  box-sizing: border-box;
  position: relative;
  width: 188px;
  height: 148px;
  min-width: 188px;
  align-items: center;
  justify-content: center;
  padding: 18px;
  border: 0;
  border-radius: 5px;
  color: #20334f;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 10px rgb(27 49 77 / 4%);
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  transition:
    background-color 0.18s ease,
    box-shadow 0.18s ease;
}
.designer-card:not(:disabled):hover,
.designer-card.is-selected {
  color: #fff;
  background: #066bff;
  box-shadow: none;
}
.designer-card:disabled {
  cursor: default;
}
.designer-card__icon {
  position: absolute;
  top: 18px;
  left: 18px;
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  place-items: center;
  border-radius: 5px;
  color: #066bff;
  background: #eaf3ff;
  font-size: 19px;
  transition: 0.18s;
}
.designer-card:not(:disabled):hover .designer-card__icon,
.designer-card.is-selected .designer-card__icon {
  color: #fff;
  background: rgb(255 255 255 / 16%);
}
.designer-card__label {
  min-width: 0;
  overflow: visible;
  text-align: center;
  white-space: nowrap;
}

@media (max-width: 440px) {
  .designer-card-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .designer-card {
    width: 100%;
    min-width: 0;
  }
}
</style>
