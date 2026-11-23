<template>
    <div ref="domRef" class="instance-wrap">
        <AnnotationPanelHeader
            :title="$$('objects-title')"
            :close-label="$$('close-panel')"
            close-title="关闭"
            @close="emit('close')"
            ><template #actions><slot name="header-actions" /></template
        ></AnnotationPanelHeader>
        <AnnotationPanelSearch
            v-model="state.labelFilter"
            :label="$$('object-search')"
            :placeholder="$$('object-search')"
            ><template #filter><ResultsFilter /></template
        ></AnnotationPanelSearch>
        <div class="arp-list">
            <div class="arp-groups-scroll">
                <section v-for="group in demoGroups" :key="group.key" class="arp-group">
                    <h3>
                        <span class="arp-group-dot" :style="{ backgroundColor: group.color }" />
                        {{ group.label }}<em>({{ group.rows.length }})</em>
                        <button
                            type="button"
                            class="arp-group-eye"
                            :title="$$('title-hide')"
                            :aria-label="group.label + $$('group-visibility')"
                            disabled
                        >
                            <EyeOutlined />
                        </button>
                        <button
                            type="button"
                            class="arp-group-toggle"
                            :aria-label="group.label + $$('group-toggle')"
                            :aria-expanded="!collapsedDemoGroups.has(group.categoryId)"
                            @click="toggleDemoGroup(group.categoryId)"
                        >
                            <CaretDownOutlined
                                v-if="!collapsedDemoGroups.has(group.categoryId)"
                            /><CaretRightOutlined v-else />
                        </button>
                    </h3>
                    <template v-if="!collapsedDemoGroups.has(group.categoryId)">
                        <ResultRow
                            v-for="row in group.rows"
                            :key="row.item.id"
                            :data="row.item"
                            :label="group.label"
                            :order="row.order"
                            :editable="canEdit()"
                            preview
                        />
                    </template>
                </section>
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
                    v-if="!demoGroups.length && !filteredList.length"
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
    import AnnotationPanelHeader from '../../panels/components/AnnotationPanelHeader.vue';
    import AnnotationPanelSearch from '../../panels/components/AnnotationPanelSearch.vue';
    import { computed, reactive } from 'vue';
    import { Empty } from 'ant-design-vue';
    import {
        EyeOutlined,
        EyeInvisibleOutlined,
        CaretDownOutlined,
        CaretRightOutlined,
    } from '@ant-design/icons-vue';
    import useInstance from './useInstance';
    import { useInjectEditor } from '../../state';
    import useUI from '../../hook/useUI';
    import ResultRow from './ResultRow.vue';
    import type { IItem } from './type';
    import ResultsFilter from '../Operation/Results/index.vue';
    import GlobalLabels from '../Operation/GlobalLabels.vue';

    const emit = defineEmits<{ (event: 'close'): void }>();
    const { state, filteredList, domRef, onClassTool, onTrackTool, $$ } = useInstance();
    const { canEdit, canOperate, isPlay } = useUI();
    const blocked = computed(() => !canOperate() || isPlay());

    // 按主视图的颜色和密度配置示例。只在列表中生成行，不创建画布对象或保存结果。
    const demoCounts: Record<string, number> = {
        'lane-line-curbside': 8,
        'lane-line-lane': 26,
        'lane-line-arrow': 16,
        'lane-line-crosswalk': 6,
        'lane-line-stop-line': 12,
        'lane-line-cross-waiting-lines': 4,
        'lane-line-ignore-area': 5,
        'lane-line-path-lane': 12,
    };
    const editor = useInjectEditor();
    const collapsedDemoGroups = reactive(
        new Set(Object.keys(demoCounts).slice(1)),
    );

    /** 展开状态随示例列表保留，独立于业务对象的加载。 */
    function toggleDemoGroup(key: string) {
        if (!collapsedDemoGroups.delete(key)) collapsedDemoGroups.add(key);
    }
    const demoGroups = computed(() => {
        const query = state.labelFilter.trim().toLowerCase();
        let order = 0;
        return editor.state.classTypes.flatMap((category) => {
            const count = demoCounts[category.id];
            // 复用当前标签目录的名称和色值，避免两处颜色配置产生偏差。
            if (!count) return [];
            const label = category.label || category.name;
            const rows = Array.from({ length: count }, (_, index) => {
                const id = `demo:${category.id}:${index + 1}`;
                const item: IItem = {
                    id,
                    key: id,
                    name: `${label}${index + 1}`,
                    isTrackItem: false,
                    annotateType: '',
                    visible: true,
                    data: [],
                    isModel: false,
                    active: [],
                };
                return { order: ++order, item };
            });
            const matchingRows = rows.filter(({ item }) => item.name.toLowerCase().includes(query));
            return matchingRows.length
                ? [{ key: `demo:${category.id}`, categoryId: category.id, label, color: category.color, rows: matchingRows }]
                : [];
        });
    });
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

<style scoped>
    .instance-wrap {
        display: flex;
        min-width: 0;
        min-height: 0;
        flex: 1;
        flex-direction: column;
        overflow: hidden;
    }
    .arp-group-eye:disabled {
        cursor: default;
    }
</style>
