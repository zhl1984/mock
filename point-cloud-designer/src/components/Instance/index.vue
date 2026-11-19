<template>
    <div ref="domRef" class="instance-wrap">
        <header class="arp-header">
            <strong>{{ $$('objects-title') }}</strong>
            <button
                type="button"
                class="arp-close-button"
                :aria-label="$$('close-panel')"
                title="关闭"
                @click="emit('close')"
            >
                <CloseCircleOutlined />
            </button>
        </header>
        <div class="arp-search-row">
            <label class="arp-search">
                <SearchOutlined />
                <input
                    v-model="state.labelFilter"
                    :placeholder="$$('object-search')"
                    :aria-label="$$('object-search')"
                />
            </label>
            <ResultsFilter />
        </div>
        <div class="arp-list">
            <div class="arp-groups-scroll">
                <section v-for="group in filteredList" :key="group.key" class="arp-group">
                    <h3>
                        <span class="arp-group-dot" :style="{ backgroundColor: group.color }" />
                        {{ group.className }}<em>({{ group.data.length }})</em>
                        <button
                            type="button"
                            class="arp-group-eye"
                            :title="$$('title-hide')"
                            :aria-label="group.className + $$('group-visibility')"
                            :disabled="blocked"
                            @click="onClassTool('toggleVisible', group)"
                        >
                            <EyeOutlined v-if="group.visible" /><EyeInvisibleOutlined v-else />
                        </button>
                        <button
                            type="button"
                            class="arp-group-toggle"
                            :aria-label="group.className + $$('group-toggle')"
                            :aria-expanded="state.activeClass.includes(group.key)"
                            @click="toggleGroup(group.key)"
                        >
                            <CaretDownOutlined
                                v-if="state.activeClass.includes(group.key)"
                            /><CaretRightOutlined v-else />
                        </button>
                    </h3>
                    <div v-if="state.activeClass.includes(group.key)">
                        <ResultRow
                            v-for="item in group.data"
                            :key="item.id"
                            :data="item"
                            :label="group.className"
                            :order="orderMap[item.id]"
                            :selected="state.trackId === item.id"
                            :disabled="blocked"
                            :editable="canEdit()"
                            @action="onTrackTool"
                        />
                    </div>
                </section>
                <a-empty
                    v-if="!filteredList.length"
                    class="arp-empty"
                    :description="$$('objects-empty')"
                    :image="Empty.PRESENTED_IMAGE_SIMPLE"
                />
            </div>
            <GlobalLabels />
        </div>
    </div>
</template>

<script setup lang="ts">
    import { computed } from 'vue';
    import { Empty } from 'ant-design-vue';
    import {
        CloseCircleOutlined,
        SearchOutlined,
        EyeOutlined,
        EyeInvisibleOutlined,
        CaretDownOutlined,
        CaretRightOutlined,
    } from '@ant-design/icons-vue';
    import useInstance from './useInstance';
    import useUI from '../../hook/useUI';
    import ResultRow from './ResultRow.vue';
    import ResultsFilter from '../Operation/Results/index.vue';
    import GlobalLabels from '../Operation/GlobalLabels.vue';

    const emit = defineEmits<{ (event: 'close'): void }>();
    const { state, filteredList, domRef, onClassTool, onTrackTool, $$ } = useInstance();
    const { canEdit, canOperate, isPlay } = useUI();
    const blocked = computed(() => !canOperate() || isPlay());
    // 序号基于完整列表，搜索后不重新编号，避免对象身份跳动。
    const orderMap = computed(() => {
        const orders: Record<string, number> = {};
        let order = 0;
        state.list.forEach((group) =>
            group.data.forEach((item) => {
                orders[item.id] = ++order;
            }),
        );
        return orders;
    });

    /** 仅展开或收起当前标签，不修改绘制标签和对象选择。 */
    function toggleGroup(key: string) {
        state.activeClass = state.activeClass.includes(key)
            ? state.activeClass.filter((value) => value !== key)
            : [...state.activeClass, key];
    }
</script>

<style scoped lang="less">
    .instance-wrap {
        box-sizing: border-box;
        display: flex;
        min-width: 0;
        min-height: 0;
        flex: 1;
        flex-direction: column;
        overflow: hidden;
        border-radius: 8px 0 0 8px;
        background: var(--pc-card-background, #0b1220);
        color: #dce6f5;
        font-family: Avenir, Helvetica, Arial, sans-serif;
        font-size: 14px;
        // 与 2D 的文本基线一致，隔离旧版 Ant Design 的全局 1.5715 行高。
        line-height: normal;
        font-synthesis: none;
        text-rendering: optimizeLegibility;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
    }
    .instance-wrap :where(button, input) {
        font-family: inherit;
    }
    .arp-header {
        display: flex;
        height: 55px;
        min-height: 55px;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 0 12px;
        border-bottom: 1px solid var(--pc-card-border, #20314a);
    }
    .arp-header strong {
        font-size: 16px;
    }
    .instance-wrap .arp-close-button {
        display: grid;
        width: 24px;
        height: 24px;
        flex: 0 0 24px;
        place-items: center;
        border: 0;
        background: transparent;
        color: #9aacbf;
        cursor: pointer;
        font-size: 18px;
    }
    .arp-header .arp-close-button {
        margin-left: auto;
    }
    .instance-wrap .arp-result-delete {
        font-size: 13px;
    }
    .instance-wrap .pc-result-filter-button {
        font-size: 17px;
    }
    .arp-close-button:hover {
        color: #fff;
    }
    .arp-search-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 14px 12px 8px;
    }
    .arp-search {
        display: flex;
        min-width: 0;
        height: 36px;
        flex: 1;
        align-items: center;
        gap: 8px;
        padding: 0 10px;
        border: 1px solid #2a405d;
        border-radius: 4px;
        background: #0f1726;
        color: #8798b1;
    }
    .arp-search input {
        width: 100%;
        min-width: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: #dce6f5;
        font-size: 13px;
    }
    .arp-search input::placeholder {
        color: #8798b1;
    }
    .arp-list {
        display: flex;
        min-height: 0;
        flex: 1;
        flex-direction: column;
        overflow: hidden;
        border-top: 1px solid var(--pc-card-border, #20314a);
    }
    .arp-groups-scroll {
        min-height: 0;
        flex: 1;
        overflow-y: auto;
    }
    .arp-group {
        padding: 10px 12px 0;
    }
    .arp-group h3 {
        display: flex;
        align-items: center;
        margin: 0 0 8px;
        color: #dce6f5;
        font-size: 13px;
        font-weight: 600;
    }
    .arp-group-eye,
    .arp-group-toggle {
        display: grid;
        width: 24px;
        height: 24px;
        place-items: center;
        margin-left: 4px;
        border: 0;
        background: transparent;
        color: #8798b1;
        cursor: pointer;
        font-size: 15px;
    }
    .arp-group-eye {
        margin-left: auto;
        border-radius: 4px;
    }
    .arp-group-eye:hover:not(:disabled),
    .arp-group-toggle:hover {
        color: #eef4ff;
    }
    .arp-group-eye:disabled {
        cursor: not-allowed;
        opacity: 0.4;
    }
    .arp-group em {
        color: #8798b1;
        font-style: normal;
        font-weight: normal;
    }
    .arp-group-dot {
        width: 7px;
        height: 7px;
        flex: 0 0 7px;
        margin-right: 7px;
        border-radius: 50%;
    }
    .arp-empty {
        margin: auto 0;
    }
    .arp-empty :deep(.ant-empty-description) {
        color: #8798b1;
    }
</style>
