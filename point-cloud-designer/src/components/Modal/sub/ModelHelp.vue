<template>
    <div class="model-help">
        <div class="model-help-search-row">
            <a-input
                v-model:value="keyword"
                class="model-help-search"
                :placeholder="$$('help-search')"
                :aria-label="$$('help-search')"
                allow-clear
            >
                <template #suffix><SearchOutlined /></template>
            </a-input>
        </div>
        <div class="model-help-content">
            <section v-for="group in visibleGroups" :key="group.id" class="model-help-group">
                <h3 class="model-help-group-title">
                    <span>{{ group.title }}</span>
                    <span class="model-help-group-line"></span>
                </h3>
                <div class="model-help-grid">
                    <div
                        v-for="shortcut in group.shortcuts"
                        :key="shortcut.id"
                        class="model-help-shortcut"
                    >
                        <span class="model-help-label">{{ shortcut.label }}</span>
                        <span class="model-help-combinations">
                            <template
                                v-for="(keys, combinationIndex) in shortcut.keys"
                                :key="combinationIndex"
                            >
                                <span v-if="combinationIndex" class="model-help-separator">{{
                                    $$('help-or')
                                }}</span>
                                <span class="model-help-combination">
                                    <template v-for="(key, keyIndex) in keys" :key="keyIndex">
                                        <span v-if="keyIndex" class="model-help-separator">+</span>
                                        <kbd class="model-help-key">{{ key }}</kbd>
                                    </template>
                                </span>
                            </template>
                        </span>
                    </div>
                </div>
            </section>
            <a-empty v-if="!visibleGroups.length" :description="$$('help-empty')" />
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed, ref, watch } from 'vue';
    import { SearchOutlined } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../../state';
    import * as locale from '../lang';

    type HotAction = { id: string; keys: string[][] };
    type HelpGroup = {
        id: string;
        title: string;
        shortcuts: Array<HotAction & { label: string }>;
    };

    const props = defineProps<{ open?: boolean }>();
    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const keyword = ref('');

    // 这里只调整帮助面板的展示内容，不参与快捷键注册或快捷键处理。
    const groups: Array<{ id: string; titleKey: string; shortcuts: HotAction[] }> = [
        {
            id: 'data',
            titleKey: 'help-group-data',
            shortcuts: [
                { id: 'previous', keys: [['Page Up']] },
                { id: 'next', keys: [['Page Down']] },
            ],
        },
        {
            id: 'actions',
            titleKey: 'help-group-actions',
            shortcuts: [
                { id: 'save', keys: [['Ctrl/⌘', 'S']] },
                { id: 'delete', keys: [['Backspace'], ['Delete']] },
                { id: 'undo', keys: [['Ctrl/⌘', 'Z']] },
                { id: 'redo', keys: [['Ctrl/⌘', 'Shift', 'Z']] },
                { id: 'rotateClockwise', keys: [['Q']] },
                { id: 'rotateCounterclockwise', keys: [['E']] },
                { id: 'nudgeUp', keys: [['W']] },
                { id: 'nudgeDown', keys: [['S']] },
                { id: 'nudgeLeft', keys: [['A']] },
                { id: 'nudgeRight', keys: [['D']] },
            ],
        },
        {
            id: 'tools',
            titleKey: 'help-group-tools',
            shortcuts: [
                { id: 'selection', keys: [['1']] },
                { id: 'move', keys: [['2']] },
            ],
        },
        {
            id: 'image',
            titleKey: 'help-group-image',
            shortcuts: [
                { id: 'zoom', keys: [['mouse-wheel']] },
                { id: 'drag', keys: [['right-mouse']] },
                { id: 'increasePointSize', keys: [['+']] },
                { id: 'decreasePointSize', keys: [['-']] },
            ],
        },
        {
            id: 'other',
            titleKey: 'help-group-other',
            shortcuts: [
                { id: 'onlySelected', keys: [['N']] },
                { id: 'toggleLabels', keys: [['M']] },
                { id: 'toggleImageHoverGuide', keys: [['Y']] },
                { id: 'toggleObjectDetail', keys: [['B']] },
                { id: 'cancel', keys: [['Esc']] },
            ],
        },
    ];

    /** 将展示专用的鼠标操作名称转换为当前语言文案。 */
    function keyLabel(key: string): string {
        if (key === 'mouse-wheel') return $$('help-mouse-wheel');
        if (key === 'right-mouse') return $$('help-right-mouse');
        return key;
    }

    // 搜索只派生面板内容，保持完整快捷键集合和实际实现不变。
    const visibleGroups = computed<HelpGroup[]>(() => {
        const query = keyword.value.trim().toLocaleLowerCase();
        return groups
            .map((group) => ({
                id: group.id,
                title: $$(group.titleKey),
                shortcuts: group.shortcuts
                    .map((shortcut) => ({
                        ...shortcut,
                        label: $$('help-action-' + shortcut.id),
                        keys: shortcut.keys.map((keys) => keys.map(keyLabel)),
                    }))
                    .filter((shortcut) =>
                        (shortcut.label + ' ' + shortcut.keys.flat().join(' '))
                            .toLocaleLowerCase()
                            .includes(query),
                    ),
            }))
            .filter((group) => group.shortcuts.length > 0);
    });

    // 每次打开从完整列表开始，避免上次筛选造成内容缺失。
    watch(
        () => props.open,
        (open) => {
            if (open) keyword.value = '';
        },
    );
</script>

<style lang="less" scoped>
    .model-help {
        --model-help-row: #111c2d;
        --model-help-key: #14243a;
        --model-help-border: #2a405d;
        --model-help-text: #dce6f5;
        --model-help-muted: #8798b1;
        color: var(--model-help-text);
        font-family: Avenir, Helvetica, Arial, sans-serif;
        // 点云独立工程的根字号为16px，rem按该工程基准对应2D的实际字号。
        font-size: 0.875rem;
        line-height: 22px;
        font-weight: 400;
    }

    .model-help-search-row {
        display: flex;
        justify-content: flex-end;
        margin-bottom: 16px;
    }

    .model-help-search {
        width: 316px;
        max-width: 100%;
        border-radius: 6px;
    }

    .model-help :deep(.ant-input-affix-wrapper),
    .model-help :deep(.ant-input) {
        background: var(--pch-bg);
        color: var(--model-help-text);
        border-color: var(--model-help-border);
        font-size: inherit;
        line-height: 22px;
    }

    .model-help :deep(.ant-input::placeholder),
    .model-help :deep(.ant-input-clear-icon),
    .model-help :deep(.ant-input-suffix),
    .model-help :deep(.ant-empty-description) {
        color: var(--model-help-muted);
    }

    .model-help :deep(.ant-input-affix-wrapper-focused),
    .model-help :deep(.ant-input-affix-wrapper:hover) {
        border-color: #1677ff;
    }

    .model-help-content {
        max-height: calc(90vh - 170px);
        padding-right: 16px;
        overflow-y: auto;
        scrollbar-width: none;
    }

    /* 与2D一样隐藏滚动条外观，保留滚轮滚动及固定的右侧留白。 */
    .model-help-content::-webkit-scrollbar {
        display: none;
    }

    .model-help-group + .model-help-group {
        margin-top: 24px;
    }

    .model-help-group-title {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 8px;
        color: var(--model-help-text);
        font-size: 1rem;
        font-weight: 500;
        line-height: 1.5714285714;
    }

    .model-help-group-line {
        height: 1px;
        flex: 1;
        background: var(--model-help-border);
    }

    .model-help-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px 48px;
        padding-left: 16px;
    }

    .model-help-shortcut {
        display: flex;
        min-height: 45px;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 4px;
        background: var(--model-help-row);
    }

    .model-help-label {
        overflow-wrap: anywhere;
    }

    .model-help-combinations,
    .model-help-combination {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }

    .model-help-combinations {
        font-size: 0.75rem;
        line-height: 1.5714285714;
        flex-shrink: 0;
        flex-wrap: wrap;
        justify-content: flex-end;
    }

    .model-help-key {
        display: inline-flex;
        min-width: 28px;
        min-height: 25px;
        align-items: center;
        justify-content: center;
        padding: 2px 8px;
        border: 1px solid var(--model-help-border);
        border-radius: 3px;
        background: var(--model-help-key);
        color: var(--model-help-text);
        font: inherit;
        white-space: nowrap;
    }

    .model-help-separator {
        color: var(--model-help-muted);
    }

    @media (max-width: 760px) {
        .model-help-grid {
            grid-template-columns: minmax(0, 1fr);
            gap: 12px;
            padding-left: 0;
        }

        .model-help-content {
            padding-right: 4px;
        }
    }
</style>
