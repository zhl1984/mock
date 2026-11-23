<template>
    <div class="arp-result-row" :class="{ 'arp-result-row--preview': preview }">
        <component
            :is="preview ? 'div' : 'button'"
            :type="preview ? undefined : 'button'"
            class="arp-result"
            :class="{ 'arp-result--selected': selected }"
            :disabled="disabled"
            :title="displayName"
            @click="handleSelect"
        >
            <span class="arp-result-index">{{ order }}</span>
            <span class="arp-result-name">{{ displayName }}</span>
            <span
                class="arp-result-source"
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
        </component>
        <button
            type="button"
            class="arp-result-edit"
            :title="$$('title-edit')"
            :aria-label="$$('title-edit')"
            :disabled="disabled || preview"
            @click="handleEdit"
            ><EditOutlined
        /></button>
        <button
            type="button"
            v-if="editable"
            class="arp-result-delete"
            :title="$$('title-delete')"
            :aria-label="$$('title-delete')"
            :disabled="disabled || preview"
            @click="handleDelete"
            ><DeleteOutlined
        /></button>
    </div>
</template>

<script setup lang="ts">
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
        order: number;
        selected?: boolean;
        disabled?: boolean;
        editable: boolean;
        preview?: boolean;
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
    // 演示轨迹的纯数字名称补上类别，自定义对象名称保持原样。
    const displayName = computed(() =>
        /^\d+$/.test(props.data.name) ? props.label + props.data.name : props.data.name,
    );
    /** 普通选择只同步对象，保留属性面板当前显隐。 */
    function handleSelect() {
        if (!props.preview) emit('action', 'select', props.data);
    }
    /** 显式编辑入口支持重新打开当前对象的属性面板。 */
    function handleEdit() {
        emit('action', 'edit', props.data);
    }
    /** 显隐独立于选择，避免点击眼睛意外打开属性。 */
    function handleVisibility() {
        if (!props.preview) emit('action', 'toggleVisible', props.data);
    }
    /** 删除继续走原确认和命令历史。 */
    function handleDelete() {
        emit('action', 'delete', props.data);
    }
</script>

<style scoped>
    .arp-result-row--preview :is(.arp-result, .arp-result-edit, .arp-result-delete) {
        cursor: default;
    }
</style>
