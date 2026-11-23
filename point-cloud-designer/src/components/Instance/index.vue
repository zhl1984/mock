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
            <div v-if="filteredList.length" class="arp-groups-scroll">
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
                            :color="group.color"
                            :selected="state.trackId === item.id"
                            :disabled="blocked"
                            :editable="canEdit()"
                            @action="onTrackTool"
                        />
                    </div>
                </section>
            </div>
            <a-empty v-else class="arp-empty" :description="$$('objects-empty')" />
            <GlobalLabels />
        </div>
    </div>
</template>

<script setup lang="ts">
    import AnnotationPanelHeader from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelHeader.vue';
    import AnnotationPanelSearch from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelSearch.vue';
    import { computed } from 'vue';
    import {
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
</style>
