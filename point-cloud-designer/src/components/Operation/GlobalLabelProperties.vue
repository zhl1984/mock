<template>
    <section
        ref="panel"
        class="pc-global-properties main-class-edit edit-class-common"
        :style="style"
        @pointerdown.stop
    >
        <header class="edit-class-header" @pointerdown="handleDrag">
            <strong class="edit-class-title">{{ propertyText('object-properties-title') }}</strong>
            <CloseCircleOutlined
                class="close"
                role="button"
                :aria-label="$$('close-panel')"
                @click="emit('close')"
            />
        </header>
        <div class="view-class-wrap">
            <label class="pc-property-field"
                ><span>{{ propertyText('property-label') }}</span
                ><a-input :value="$$('global-tag')" disabled
            /></label>
            <label class="pc-property-field"
                ><span>{{ propertyText('property-object-name') }}</span
                ><a-input :value="name" disabled
            /></label>
            <div v-for="field in fields" :key="field.key" class="pc-property-field">
                <span>{{ $$(field.title) }}</span>
                <a-radio-group
                    v-if="field.options"
                    :value="values[field.key]"
                    :disabled="!canEdit()"
                    @change="emit('radio-change', field.key, $event)"
                >
                    <a-radio
                        v-for="option in field.options"
                        :key="option.value"
                        :value="option.value"
                        >{{ option.label }}</a-radio
                    >
                </a-radio-group>
                <input
                    v-else
                    class="ant-input"
                    type="number"
                    min="1"
                    step="1"
                    :value="values[field.key]"
                    :disabled="!canEdit()"
                    @change="emit('lane-change', $event)"
                />
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
    import { ref } from 'vue';
    import { CloseCircleOutlined } from '@ant-design/icons-vue';
    import type { RadioChangeEvent } from 'ant-design-vue';
    import { useInjectEditor } from '../../state';
    import { useDraggablePanel } from '../EditClass/useDraggablePanel';
    import useUI from '../../hook/useUI';
    import * as locale from '../Instance/lang';
    import * as propertyLocale from '../EditClass/lang';
    import type { GlobalField, GlobalFieldKey } from './globalLabelTypes';

    defineProps<{ name: string; fields: GlobalField[]; values: Record<GlobalFieldKey, string> }>();
    const emit = defineEmits<{
        (event: 'close'): void;
        (event: 'radio-change', key: GlobalFieldKey, value: RadioChangeEvent): void;
        (event: 'lane-change', value: Event): void;
    }>();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const propertyText = editor.bindLocale(propertyLocale);
    const { canEdit } = useUI();
    const panel = ref<HTMLElement>();
    const { style, start } = useDraggablePanel(panel, () => true);

    /** 关闭图标不启动拖动，其他标题位置复用点云属性面板限位。 */
    function handleDrag(event: PointerEvent) {
        if (event.target instanceof Element && event.target.closest('.close')) return;
        start(event);
    }
</script>

<style scoped lang="less">
    .pc-global-properties .pc-property-field :deep(.ant-radio-group) {
        display: flex;
        flex-wrap: wrap;
        gap: 0 4px;
    }
    .pc-global-properties .ant-input:disabled {
        color: #8798b1;
    }
</style>
