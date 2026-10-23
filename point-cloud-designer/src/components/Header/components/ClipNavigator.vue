<template>
    <div class="clip-navigator" :title="titleText">
        <button
            class="clip-navigator__arrow"
            type="button"
            :disabled="disabled || clipIndex <= 0"
            :title="prevLabel"
            @click="handlePrevious"
        >
            <LeftOutlined />
            <span>{{ prevLabel }}</span>
        </button>
        <a-input-number
            :disabled="disabled"
            v-model:value="inputValue"
            size="small"
            :min="1"
            :max="total"
            :step="1"
            @press-enter="commitValue"
            @blur="commitValue"
        />
        <span class="clip-navigator__separator">/</span>
        <span class="clip-navigator__total">{{ total }}</span>
        <button
            class="clip-navigator__arrow"
            type="button"
            :disabled="disabled || clipIndex >= total - 1"
            :title="nextLabel"
            @click="handleNext"
        >
            <span>{{ nextLabel }}</span>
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
        return `当前样本 ${props.clipIndex + 1}/${props.total}`;
    });

    const inputValue = ref(props.clipIndex + 1);

    watch(
        () => props.clipIndex,
        (index) => {
            inputValue.value = index + 1;
        },
    );

    /** Commit a complete sample number without switching while typing. */
    function commitValue() {
        const value = Number(inputValue.value);
        if (Number.isInteger(value)) emit('change', value);
        else inputValue.value = props.clipIndex + 1;
    }

    /** Previous and next use the same save-before-switch flow as direct input. */
    function handlePrevious() {
        emit('change', props.clipIndex);
    }

    /** Sample numbers are one-based, while the current clip index is zero-based. */
    function handleNext() {
        emit('change', props.clipIndex + 2);
    }
</script>

<style lang="less">
    .clip-navigator {
        height: 30px;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        color: #e8f1ff;
        max-width: 100%;
        flex-shrink: 0;
    }

    .clip-navigator .ant-input-number {
        width: 78px;
        height: 24px;
        line-height: 22px;
        border-color: #aeb8c8;
        border-radius: 2px;
        background: #ffffff;
        color: #1d2733;
    }

    .clip-navigator .ant-input-number-input {
        height: 22px;
        padding: 0 7px;
        text-align: center;
        color: #1d2733;
        font-size: 13px;
        line-height: 22px;
    }

    .clip-navigator .ant-input-number-handler-wrap {
        display: none;
    }

    .clip-navigator__separator,
    .clip-navigator__total {
        transform: translateY(2px);
        display: inline-flex;
        align-items: center;
        height: 24px;
        line-height: 24px;
        color: #dce6f5;
        font-size: 13px;
        white-space: nowrap;
    }

    .clip-navigator__arrow {
        height: 28px;
        padding: 0 10px;
        margin: 0 3px;
        border: 1px solid #2a4f78;
        border-radius: 6px;
        background: #1a3354;
        color: #d6e7ff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        font-size: 13px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
    }

    .clip-navigator__arrow:hover:not(:disabled) {
        color: #ffffff;
        border-color: #3b8fd6;
        background: #214872;
    }

    .clip-navigator__arrow:disabled {
        color: #5a6b82;
        border-color: #24364f;
        background: #121c2c;
        cursor: not-allowed;
    }
</style>
