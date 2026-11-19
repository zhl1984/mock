<template>
    <a-popover
        v-model:visible="panelVisible"
        trigger="click"
        placement="bottomRight"
        overlayClassName="pc-result-filter-popup"
    >
        <template #content>
            <div class="operation-results">
                <div class="filter-wrap">
                    <div class="filter-label">{{ $$('resultsSource') }}</div>
                    <a-select
                        :disabled="editor.state.status === StatusType.Play"
                        v-model:value="sourceCategory"
                        style="width: 100%"
                        :options="sourceCategoryOptions"
                        :getPopupContainer="getPopupContainer"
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
                            :getPopupContainer="getPopupContainer"
                        />
                    </label>
                    <label class="filter-field horizontal">
                        <span>{{ $$('labelOcclusion') }}</span>
                        <a-select
                            v-model:value="qualityFilters.occlusion"
                            size="small"
                            :disabled="editor.state.status === StatusType.Play"
                            :options="occlusionOptions"
                            :getPopupContainer="getPopupContainer"
                        />
                    </label>
                    <button
                        v-if="hasFilters"
                        class="clear-filter"
                        type="button"
                        :disabled="editor.state.status === StatusType.Play"
                        @click="clearFilters"
                    >
                        {{ $$('labelClearFilter') }}
                    </button>
                </div>
            </div>
        </template>
        <button
            type="button"
            class="pc-result-filter-button"
            :class="{ 'pc-result-filter-button--active': hasFilters || panelVisible }"
            :title="$$('labelFilter')"
            :aria-label="$$('labelFilter')"
            :aria-expanded="panelVisible"
        >
            <FilterOutlined />
        </button>
    </a-popover>
</template>

<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import { FilterOutlined } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../../state';
    import { StatusType, SourceType } from 'pc-editor';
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
    const panelVisible = ref(false);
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
    // Keep the trigger highlighted when any of the three filters is in use.
    const hasFilters = computed(() => {
        return (
            sourceCategory.value !== SOURCE_CATEGORY_ALL ||
            qualityFilters.confidence !== 'all' ||
            qualityFilters.occlusion !== 'all'
        );
    });

    /** Keep select menus inside the popover so choosing an option does not close it. */
    function getPopupContainer(trigger: HTMLElement): HTMLElement {
        return trigger.parentElement || trigger;
    }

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

    /** Apply the source category to the existing source IDs and refresh visible objects. */
    function updateSourceCategory(value: string, reload = true) {
        let { FILTER_ALL, withoutTaskId } = state.config;
        let sources = state.sources || [];

        if (value === SOURCE_CATEGORY_ALL) {
            // The sentinel includes both human and model result sources.
            state.sourceFilters = [FILTER_ALL];
        } else if (value === SOURCE_CATEGORY_AI) {
            // An empty model source list intentionally produces no visible AI results.
            state.sourceFilters = sources
                .filter((source) => source.sourceType === SourceType.MODEL)
                .map((source) => source.sourceId);
        } else {
            // Annotations without a task still count as human results.
            let humanSources = sources
                .filter((source) => source.sourceType !== SourceType.MODEL)
                .map((source) => source.sourceId);
            state.sourceFilters = humanSources.length > 0 ? humanSources : [withoutTaskId];
        }

        if (reload) updateData();
    }

    /** Reuse the existing data pipeline for scene visibility and result counts. */
    function updateData() {
        editor.selectObject();
        editor.dataManager.loadDataFromManager();
    }

    /** Reset all three filters without changing the label search or closing the panel. */
    function clearFilters() {
        sourceCategory.value = SOURCE_CATEGORY_ALL;
        qualityFilters.confidence = 'all';
        qualityFilters.occlusion = 'all';
        updateSourceCategory(SOURCE_CATEGORY_ALL);
    }
</script>

<style lang="less">
    .pc-result-filter-button {
        display: grid;
        width: 36px;
        height: 36px;
        flex: 0 0 36px;
        place-items: center;
        padding: 0;
        border: 1px solid #2a405d;
        border-radius: 4px;
        background: #0f1726;
        color: #8798b1;
        cursor: default;
        font-size: 17px;
    }

    .pc-result-filter-button:hover,
    .pc-result-filter-button:focus-visible,
    .pc-result-filter-button--active {
        color: #66a8ff;
        border-color: #2f8cff;
        background: #16385f;
    }

    .pc-result-filter-popup {
        .ant-popover-inner {
            border: 1px solid #2a405d;
            border-radius: 6px;
            background: #0f1726;
        }

        .ant-popover-inner-content {
            padding: 0;
        }

        .ant-popover-arrow {
            border-color: #2a405d;
        }

        .ant-popover-arrow-content {
            background: #0f1726;
        }

        .operation-results {
            width: 260px;
            border-radius: 6px;
        }
    }

    .operation-results {
        padding: 10px 12px 10px 12px;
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
