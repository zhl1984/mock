<template>
    <button
        type="button"
        class="item"
        :class="{ 'iaw-tool--active': active }"
        :style="buttonStyle"
        :title="title"
        :disabled="disabled"
        :aria-label="title"
        @click="onClick"
    >
        <span
            v-if="geoSvg"
            class="tool-geo-wrap"
            v-html="geoSvg"
        ></span>
        <i v-else :class="icon"></i>
        <span class="msg" v-show="hasMsg">+</span>
    </button>
</template>

<script setup lang="ts">
    import { computed } from 'vue';
    import { GEO_SVG, isGeoIconClass } from './geoIcons';

    const props = defineProps<{
        active?: boolean;
        buttonStyle?: any;
        disabled?: boolean;
        hasMsg?: boolean;
        icon: string;
        title: string;
    }>();

    const emit = defineEmits<{
        (event: 'click'): void;
    }>();

    function onClick() {
        if (props.disabled) return;
        emit('click');
    }

    const geoSvg = computed(() => {
        if (!isGeoIconClass(props.icon)) return '';
        return GEO_SVG[props.icon] || '';
    });
</script>

<style lang="less" scoped>
    .tool-geo-wrap {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        line-height: 0;

        :deep(svg) {
            display: block;
        }
    }
</style>
