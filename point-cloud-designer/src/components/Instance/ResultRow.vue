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
            <span class="arp-result-index">{{ order }}</span>
            <span class="arp-result-name">{{ displayName }}</span>
            <span
                class="arp-result-source"
                :class="{
                    'arp-result-source--ai': data.isModel,
                    'arp-result-source--manual': !data.isModel,
                }"
                >{{ data.isModel ? 'AI' : $$('source-human') }}</span
            >
            <EyeOutlined
                v-if="data.visible"
                class="arp-visible"
                @click.stop="handleVisibility"
            /><EyeInvisibleOutlined v-else class="arp-visible" @click.stop="handleVisibility" />
        </button>
        <button
            type="button"
            class="arp-result-edit"
            :title="$$('title-edit')"
            :aria-label="$$('title-edit')"
            :disabled="disabled"
            @click="handleEdit"
            ><EditOutlined
        /></button>
        <button
            type="button"
            v-if="editable"
            class="arp-result-delete"
            :title="$$('title-delete')"
            :aria-label="$$('title-delete')"
            :disabled="disabled"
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

<style scoped lang="less">
    .arp-result-row {
        position: relative;
    }
    .arp-result-row .arp-result {
        // 与2D共用行定位基准和操作预留宽度，避免边框参与按钮间距。
        padding-right: 66px;
    }
    .arp-result-row:has(.arp-result-delete) .arp-result {
        padding-right: 94px;
    }
    .arp-result-edit {
        position: absolute;
        top: 6px;
        right: 34px;
    }
    .arp-result-row:has(.arp-result-delete) .arp-result-edit {
        right: 62px;
    }
    .arp-result {
        display: flex;
        width: 100%;
        height: 36px;
        align-items: center;
        gap: 8px;
        margin-bottom: 5px;
        padding: 0 9px;
        border: 1px solid #1d2f49;
        border-radius: 3px;
        background: #111c2d;
        color: #b7c4d7;
        cursor: pointer;
        text-align: left;
        font-family: inherit;
        font-size: 14px;
    }
    .arp-result--selected {
        border-color: #1668dc;
        background: #102340;
        color: #e6f4ff;
    }
    .arp-result-index {
        display: grid;
        width: 18px;
        height: 18px;
        flex: 0 0 18px;
        place-items: center;
        border-radius: 50%;
        background: #293d58;
        font-size: 11px;
    }
    .arp-result-name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .arp-result-source {
        flex: 0 0 auto;
        font-size: 11px;
        font-weight: 600;
    }
    .arp-result-source--ai {
        color: #64a8ff;
    }
    .arp-result-source--manual {
        color: #2f8cff;
    }
    .arp-visible {
        position: absolute;
        top: 6px;
        right: 6px;
        display: inline-flex;
        width: 24px;
        height: 24px;
        flex: 0 0 24px;
        align-items: center;
        justify-content: center;
        border-radius: 4px;
        color: #8798b1;
    }
    .arp-result-row:has(.arp-result-delete) .arp-visible {
        right: 34px;
    }
    .arp-result-delete {
        position: absolute;
        top: 6px;
        right: 6px;
    }
    .arp-result-edit,
    .arp-result-delete {
        display: grid;
        width: 24px;
        height: 24px;
        place-items: center;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: #8798b1;
        cursor: pointer;
        font-size: 13px;
    }
    .arp-visible:hover,
    .arp-result-edit:hover:not(:disabled),
    .arp-result-delete:hover:not(:disabled) {
        background: rgb(127 150 175 / 12%);
        color: #66a8ff;
    }
    .arp-result-delete:hover:not(:disabled) {
        color: #ff7875;
    }
    .arp-result button:disabled,
    .arp-result-edit:disabled,
    .arp-result-delete:disabled {
        cursor: not-allowed;
        opacity: 0.45;
    }
</style>
