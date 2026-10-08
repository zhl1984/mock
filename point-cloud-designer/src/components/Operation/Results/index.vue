<template>
    <Collapse :header="$$('resultsSource')">
        <div class="operation-results">
            <div class="filter-wrap">
                <div class="filter-label">{{ $$('resultsSource') }}</div>
                <a-select
                    :disabled="editor.state.status === StatusType.Play"
                    v-model:value="sourceCategory"
                    style="width: 100%"
                    :options="sourceCategoryOptions"
                    @change="updateSourceCategory"
                >
                </a-select>
            </div>
            <div class="quality-filter">
                <label class="filter-field horizontal">
                    <span>{{ $$('labelConfidence') }}</span>
                    <a-select
                        v-model:value="qualityFilters.confidence"
                        size="small"
                        :disabled="editor.state.status === StatusType.Play"
                        :options="confidenceOptions"
                    />
                </label>
                <label class="filter-field horizontal">
                    <span>{{ $$('labelOcclusion') }}</span>
                    <a-select
                        v-model:value="qualityFilters.occlusion"
                        size="small"
                        :disabled="editor.state.status === StatusType.Play"
                        :options="occlusionOptions"
                    />
                </label>
                <button
                    v-if="hasQualityFilters"
                    class="clear-filter"
                    type="button"
                    @click="clearFilters"
                >
                    {{ $$('labelClearFilter') }}
                </button>
            </div>
            <!-- <div class="result-source-wrap">
                <div
                    @click="onClick(item)"
                    :class="
                        item.sourceId === state.activeSourceData
                            ? 'source-item active'
                            : 'source-item'
                    "
                    v-for="item in filterTabs"
                >
                    <i
                        class="iconfont icon-file"
                        v-if="item.sourceType === SourceType.DATA_FLOW"
                    ></i>
                    <i class="iconfont icon-a-122" v-else></i>
                    <span class="name limit" :title="itemName(item)">{{ itemName(item) }}</span>
                    <CloseOutlined
                        :style="{ opacity: item.sourceId === state.activeSourceData ? '0' : '1' }"
                        class="remove"
                        @click.stop="
                            item.sourceId === state.activeSourceData ? null : onRemove(item)
                        "
                    />
                </div>
            </div> -->
        </div>
    </Collapse>
</template>

<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import { useInjectEditor } from '../../../state';
    import { StatusType, SourceType } from 'pc-editor';
    import Collapse from '../../Collapse/index.vue';
    import * as locale from './lang';

    export interface IFilter {
        value?: string;
        label: string;
        // type: SourceType;
        options?: { value: string; label: string }[];
    }

    let editor = useInjectEditor();
    let $$ = editor.bindLocale(locale);
    let { state } = editor;
    const SOURCE_CATEGORY_ALL = 'all';
    const SOURCE_CATEGORY_HUMAN = 'human';
    const SOURCE_CATEGORY_AI = 'ai';
    let sourceCategory = ref(SOURCE_CATEGORY_ALL);
    let qualityFilters = state.qualityFilters;

    let filterTabs = computed(() => {
        let { FILTER_ALL } = state.config;
        let filterMap = {};
        let hasAll = false;
        state.sourceFilters.forEach((e) => {
            if (e === FILTER_ALL) hasAll = true;
            else filterMap[e] = true;
        });

        let tabs = state.sources.filter((e) => hasAll || filterMap[e.sourceId]);

        return tabs;
    });

    watch(
        () => filterTabs.value,
        () => {
            if (
                filterTabs.value.length > 0 &&
                !filterTabs.value.find((e) => e.sourceId === state.activeSourceData)
            ) {
                state.activeSourceData = filterTabs.value[0].sourceId;
            }
        },
    );

    let sourceCategoryOptions = computed(() => [
        { value: SOURCE_CATEGORY_ALL, label: $$('labelAll') },
        { value: SOURCE_CATEGORY_HUMAN, label: $$('labelGroundTruth') },
        { value: SOURCE_CATEGORY_AI, label: $$('labelAI') },
    ]);

    let confidenceOptions = computed(() => [
        { value: 'all', label: $$('labelAll') },
        { value: 'high', label: $$('labelHigh') },
        { value: 'medium', label: $$('labelMedium') },
        { value: 'low', label: $$('labelLow') },
    ]);

    let occlusionOptions = computed(() => [
        { value: 'all', label: $$('labelAll') },
        { value: 'yes', label: $$('labelYes') },
        { value: 'no', label: $$('labelNo') },
    ]);
    let hasQualityFilters = computed(() => {
        return qualityFilters.confidence !== 'all' || qualityFilters.occlusion !== 'all';
    });

    watch(
        () => state.sources,
        () => {
            updateSourceCategory(sourceCategory.value, false);
        },
    );
    watch(
        () => ({ ...qualityFilters }),
        () => {
            updateData();
        },
    );

    function updateSourceCategory(value: string, reload = true) {
        let { FILTER_ALL, withoutTaskId } = state.config;
        let sources = state.sources || [];

        if (value === SOURCE_CATEGORY_ALL) {
            state.sourceFilters = [FILTER_ALL];
        } else if (value === SOURCE_CATEGORY_AI) {
            state.sourceFilters = sources
                .filter((source) => source.sourceType === SourceType.MODEL)
                .map((source) => source.sourceId);
        } else {
            let humanSources = sources
                .filter((source) => source.sourceType !== SourceType.MODEL)
                .map((source) => source.sourceId);
            state.sourceFilters = humanSources.length > 0 ? humanSources : [withoutTaskId];
        }

        if (reload) updateData();
    }

    function updateData() {
        editor.selectObject();
        editor.dataManager.loadDataFromManager();
    }

    function clearFilters() {
        sourceCategory.value = SOURCE_CATEGORY_ALL;
        qualityFilters.confidence = 'all';
        qualityFilters.occlusion = 'all';
        updateSourceCategory(SOURCE_CATEGORY_ALL);
    }
</script>

<style lang="less">
    .operation-results {
        padding: 10px;
        background: #0f1726;

        .ant-select-selection-overflow-item-suffix {
            display: none;
        }

        .filter-wrap {
            display: flex;
            flex-direction: column;
            gap: 6px;
            align-items: center;

            .filter-label {
                width: 100%;
                color: #d9e4f5;
                font-size: 13px;
                font-weight: 600;
            }

            .title {
                // color: rgba(177, 177, 177, 0.85);
                margin-right: 6px;
            }

            .ant-select-multiple .ant-select-selection-item {
                max-width: 70px;
            }
        }

        .ant-select {
            color: #dce6f5;
        }

        .ant-select-selector {
            background: #111c2d !important;
            border-color: #2a405d !important;
            color: #dce6f5 !important;
            border-radius: 6px !important;
        }

        .ant-select-selection-item,
        .ant-select-selection-placeholder {
            color: #dce6f5 !important;
        }

        .ant-select-arrow {
            color: #8798b1;
        }

        .quality-filter {
            display: flex;
            flex-direction: column;
            gap: 8px;
            margin-top: 10px;
            padding-top: 10px;
            border-top: 1px solid #1e304a;
            color: #b7c4d7;

            .ant-checkbox-wrapper {
                color: #b7c4d7;
                font-size: 13px;
            }

            .ant-checkbox-inner {
                background: #111c2d;
                border-color: #385577;
            }
        }

        .filter-field {
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 5px;
            color: #8798b1;
            font-size: 12px;

            .ant-select {
                width: 100%;
            }

            &.horizontal {
                display: grid;
                grid-template-columns: 56px minmax(0, 1fr);
                align-items: center;
                gap: 8px;
            }
        }

        .clear-filter {
            align-self: flex-end;
            padding: 0;
            border: 0;
            color: #2f8cff;
            background: transparent;
            font-size: 12px;
            line-height: 18px;
            cursor: pointer;

            &:hover {
                color: #66a8ff;
            }
        }

        .result-source-wrap {
            // min-height: 100px;
            background: #1e1f23;
            padding: 10px 0px;

            .source-item {
                display: inline-block;
                font-size: 14px;
                line-height: 16px;
                border: 1px solid rgba(222, 229, 235, 1);
                padding: 4px 6px;
                border-radius: 4px;
                margin-right: 4px;
                margin-top: 4px;
                cursor: pointer;
                user-select: none;

                .iconfont {
                    vertical-align: middle;
                    font-size: 12px;
                    margin-right: 4px;
                }
                .remove {
                    font-size: 12px;
                    vertical-align: middle;
                }

                .name {
                    display: inline-block;
                    max-width: 85px;
                    vertical-align: middle;
                }

                &.active {
                    background: red;
                    color: white;
                    border-color: transparent;
                }
            }
        }
    }
</style>
