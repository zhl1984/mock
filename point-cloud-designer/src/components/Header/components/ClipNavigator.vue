<template>
    <div class="clip-navigator" :title="titleText">
        <button
            class="clip-navigator__arrow"
            type="button"
            :disabled="disabled || clipIndex <= 0"
            :title="prevLabel"
            :aria-label="prevLabel"
            @click="handlePrevious"
        >
            <LeftOutlined />
        </button>
        <input
            class="clip-navigator__input"
            :disabled="disabled"
            v-model="inputValue"
            inputmode="numeric"
            :aria-label="currentLabel"
            @keydown.enter="commitValue"
            @blur="commitValue"
        />
        <span class="clip-navigator__total">/ {{ total }}</span>
        <button
            class="clip-navigator__arrow"
            type="button"
            :disabled="disabled || clipIndex >= total - 1"
            :title="nextLabel"
            :aria-label="nextLabel"
            @click="handleNext"
        >
            <RightOutlined />
        </button>
    </div>
</template>

<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import { LeftOutlined, RightOutlined } from '@ant-design/icons-vue';

    const props = withDefaults(
        defineProps<{
            clipIndex: number;
            total: number;
            disabled?: boolean;
            prevLabel: string;
            nextLabel: string;
            currentLabel: string;
        }>(),
        {
            disabled: false,
        },
    );

    const emit = defineEmits<{
        (e: 'change', value: number | string | null): void;
        (e: 'blur'): void;
    }>();

    const titleText = computed(() => {
        return `${props.currentLabel} ${props.clipIndex + 1}/${props.total}`;
    });

    const inputValue = ref<string | number>(props.clipIndex + 1);

    watch(
        () => props.clipIndex,
        (index) => {
            inputValue.value = index + 1;
        },
    );

    /** 回车/失焦才确认；与2D一致，空值恢复、越界限位、小数向下取整。 */
    function commitValue() {
        const value = Number(inputValue.value);
        // 忙碌时只恢复显示，回车后的失焦及当前序号均不重复触发切换。
        if (
            !props.disabled &&
            props.total > 0 &&
            String(inputValue.value).trim() &&
            Number.isFinite(value)
        ) {
            const next = Math.max(1, Math.min(props.total, Math.floor(value)));
            if (next !== props.clipIndex + 1) emit('change', next);
        }
        // 不预先展示目标序号，保存失败时仍准确显示实际所在样本。
        inputValue.value = props.clipIndex + 1;
    }

    /** Previous and next use the same save-before-switch flow as direct input. */
    function handlePrevious() {
        // 首尾和忙碌状态同时在事件层限位，保留切换前保存流程。
        if (!props.disabled && props.clipIndex > 0) emit('change', props.clipIndex);
    }

    /** Sample numbers are one-based, while the current clip index is zero-based. */
    function handleNext() {
        // 样本序号从1开始，事件目标需比当前索引加2。
        if (!props.disabled && props.clipIndex < props.total - 1)
            emit('change', props.clipIndex + 2);
    }
</script>

<style scoped lang="less">
    .clip-navigator {
        height: 28px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: #b7c4d7;
        font-family: Avenir, Helvetica, Arial, sans-serif;
        font-size: 13px;
        line-height: normal;
        max-width: 100%;
        flex-shrink: 0;
    }

    .clip-navigator__input {
        box-sizing: border-box;
        width: 60px;
        height: 28px;
        flex-shrink: 0;
        padding: 0 8px;
        border: 1px solid #2a405d;
        border-radius: 4px;
        outline: none;
        background: #111c2d;
        color: #b7c4d7;
        font: inherit;
        font-weight: 400;
        line-height: 26px;
        text-align: center;
        font-variant-numeric: tabular-nums;
    }
    .clip-navigator__input:hover:not(:disabled),
    .clip-navigator__input:focus {
        border-color: #1668dc;
        box-shadow: none;
    }
    .clip-navigator__total {
        display: inline-flex;
        align-items: center;
        height: 28px;
        flex-shrink: 0;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .clip-navigator__arrow {
        width: 28px;
        height: 28px;
        flex-shrink: 0;
        padding: 0;
        border: 1px solid #2a405d;
        border-radius: 4px;
        background: #111c2d;
        color: #b7c4d7;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font: inherit;
        font-weight: 400;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
    }

    .clip-navigator__arrow:hover:not(:disabled),
    .clip-navigator__arrow:focus-visible {
        color: #2f8cff;
        border-color: #1668dc;
    }

    .clip-navigator__arrow:disabled,
    .clip-navigator__input:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
</style>
