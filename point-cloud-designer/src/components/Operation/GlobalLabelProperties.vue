<template>
    <section
        ref="panel"
        class="pc-global-properties main-class-edit edit-class-common annotation-detail-panel"
        :class="{ 'pc-global-properties--docked': docked }"
        :style="docked ? undefined : style"
    >
        <AnnotationPanelHeader
            class="adp-header"
            :title="propertyText('object-properties-title')"
            :close-label="$$('close-panel')"
            close-title="关闭"
            @drag-start="handleDrag"
            @close="emit('close')"
            ><template #actions><slot name="header-actions" /></template
        ></AnnotationPanelHeader>
        <div class="adp-form">
            <label class="adp-field"
                ><span>{{ propertyText('property-label') }}<span class="adp-required" aria-hidden="true"> *</span></span
                ><a-select :value="$$('global-tag')" aria-required="true" disabled
            /></label>
            <label class="adp-field"
                ><span>{{ propertyText('property-object-name') }}</span
                ><a-input :value="name" disabled
            /></label>
            <template v-for="field in fields" :key="field.key">
              <fieldset v-if="field.options" class="adp-fieldset">
                <legend>{{ $$(field.title) }}</legend>
                <a-radio-group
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
              </fieldset>
              <label v-else class="adp-field">
                <span>{{ $$(field.title) }}</span>
                <input
                    class="ant-input"
                    type="number"
                    min="1"
                    step="1"
                    :value="values[field.key]"
                    :disabled="!canEdit()"
                    @change="emit('lane-change', $event)"
                />
              </label>
            </template>
        </div>
    </section>
</template>

<script setup lang="ts">
    import { ref } from 'vue';
    import AnnotationPanelHeader from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelHeader.vue';
    import type { RadioChangeEvent } from 'ant-design-vue';
    import { useInjectEditor } from '../../state';
    import { useDraggablePanel } from '../EditClass/useDraggablePanel';
    import useUI from '../../hook/useUI';
    import * as locale from '../Instance/lang';
    import * as propertyLocale from '../EditClass/lang';
    import type { GlobalField, GlobalFieldKey } from './globalLabelTypes';

    const props = defineProps<{
        docked?: boolean;
        name: string;
        fields: GlobalField[];
        values: Record<GlobalFieldKey, string>;
    }>();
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
        if (props.docked || (event.target instanceof Element && event.target.closest('button')))
            return;
        start(event);
    }
</script>
