<template>
    <div class="clip-navigator iaw-samples" :title="titleText">
        <button
            class="font-sm"
            type="button"
            :disabled="disabled || clipIndex <= 0"
            :title="prevLabel"
            :aria-label="prevLabel"
            @click="handlePrevious"
        >
            <LeftOutlined />
        </button>
        <input
            class="iaw-sample-input font-base"
            :disabled="disabled"
            v-model="inputValue"
            inputmode="numeric"
            :aria-label="currentLabel"
            @keydown.enter="commitValue"
            @blur="commitValue"
        />
        <span class="iaw-sample-total font-base">/ {{ total }}</span>
        <button
            class="font-sm"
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
