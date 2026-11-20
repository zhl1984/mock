<script setup lang="ts">
    import { computed } from 'vue';
    import { Popover } from 'ant-design-vue';
    import AnnotationPanelModeControl from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelModeControl.vue';
    import type { FunctionPanelMode } from '../../../../src/views/image-annotation-workbench/useFunctionPanels';
    import { useInjectEditor } from '../../state';
    import * as locale from './panelLocale';
    const props = defineProps<{ mode: FunctionPanelMode; title: string }>();
    const emit = defineEmits<{ (event: 'change', mode: FunctionPanelMode): void }>();
    const text = useInjectEditor().bindLocale(locale);
    // 旧版点云仅适配语言与Popover接口，不定义独立图标、模板或样式。
    const labels = computed(() => ({
        unfixed: text('unfixed'),
        fixed: text('fixed'),
        floating: text('floating'),
    }));
</script>
<template>
    <AnnotationPanelModeControl
        v-bind="props"
        :overlay-component="Popover"
        :labels="labels"
        legacy-popover
        @change="emit('change', $event)"
    />
</template>
