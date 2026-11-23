<template>
    <div class="arp-result-row">
        <button
            type="button"
            class="arp-result"
            :class="{ 'arp-result--selected': selected }"
            :disabled="disabled"
            :title="displayName"
            @click="handleSelect"
        >
            <AnnotationObjectToolIcon :shape="toolShape" :color="color" />
            <span class="arp-result-name font-sm">{{ displayName }}</span>
            <span
                class="arp-result-source font-xs"
                :class="{
                    'arp-result-source--ai': data.isModel,
                    'arp-result-source--manual': !data.isModel,
                }"
                ><span v-for="(character, index) in sourceCharacters" :key="index">{{
                    character
                }}</span></span
            >
            <EyeOutlined
                v-if="data.visible"
                class="arp-visible"
                @click.stop="handleVisibility"
            /><EyeInvisibleOutlined v-else class="arp-visible" @click.stop="handleVisibility" />
        </button>
        <button
            type="button"
            class="arp-result-edit font-sm"
            :title="$$('title-edit')"
            :aria-label="$$('title-edit')"
            :disabled="disabled"
            @click="handleEdit"
            ><EditOutlined
        /></button>
        <button
            type="button"
            v-if="editable"
            class="arp-result-delete font-sm"
            :title="$$('title-delete')"
            :aria-label="$$('title-delete')"
            :disabled="disabled"
            @click="handleDelete"
            ><DeleteOutlined
        /></button>
    </div>
</template>

<script setup lang="ts">
    import AnnotationObjectToolIcon from '../../../../src/views/image-annotation-workbench/components/AnnotationObjectToolIcon.vue';
    import { computed } from 'vue';
    import {
        EyeOutlined,
        EyeInvisibleOutlined,
        DeleteOutlined,
        EditOutlined,
    } from '@ant-design/icons-vue';
    import type { IItem } from './type';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';
    const props = defineProps<{
        data: IItem;
        label: string;
        color: string;
        selected: boolean;
        disabled: boolean;
        editable: boolean;
    }>();
    const emit = defineEmits<{
        (
            event: 'action',
            action: 'select' | 'toggleVisible' | 'delete' | 'edit',
            item: IItem,
        ): void;
    }>();
    const $$ = useInjectEditor().bindLocale(locale);
    const sourceCharacters = computed(() =>
        Array.from(props.data.isModel ? 'AI' : $$('source-human')),
    );
    // 融合轨迹可能同时含立体框和相机投影，图标以立体图元为准。
    const toolShape = computed(() =>
        props.data.data.some(({ annotateType }) => annotateType === '3d' || annotateType === 'box2d')
            ? 'cuboid'
            : 'rectangle',
    );
    // 演示轨迹的纯数字名称补上类别，自定义对象名称保持原样。
    const displayName = computed(() =>
        /^\d+$/.test(props.data.name) ? props.label + props.data.name : props.data.name,
    );
    /** 普通选择只同步对象，保留属性面板当前显隐。 */
    function handleSelect() {
        emit('action', 'select', props.data);
    }
    /** 显式编辑入口支持重新打开当前对象的属性面板。 */
    function handleEdit() {
        emit('action', 'edit', props.data);
    }
    /** 显隐独立于选择，避免点击眼睛意外打开属性。 */
    function handleVisibility() {
        emit('action', 'toggleVisible', props.data);
    }
    /** 删除继续走原确认和命令历史。 */
    function handleDelete() {
        emit('action', 'delete', props.data);
    }
</script>
