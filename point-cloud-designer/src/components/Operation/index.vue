<template>
    <div class="pc-editor-operation" :class="{ 'pc-editor-operation--collapsed': !panelOpen }">
        <div v-show="panelOpen" class="pc-operation-content">
            <Instance v-show="activeTab === 'results'" @close="panelOpen = false" />
            <QcComments v-show="activeTab === 'comments'" @close="panelOpen = false" />
        </div>
        <nav class="pc-operation-tabs" aria-label="标注面板页签" role="tablist">
            <button
                type="button"
                role="tab"
                aria-label="标注对象"
                title="标注对象"
                :class="{ 'pc-operation-tab--active': panelOpen && activeTab === 'results' }"
                :aria-selected="panelOpen && activeTab === 'results'"
                @click="openTab('results')"
            >
                <ScanOutlined />
            </button>
            <button
                type="button"
                role="tab"
                aria-label="审核批注"
                title="审核批注"
                :class="{ 'pc-operation-tab--active': panelOpen && activeTab === 'comments' }"
                :aria-selected="panelOpen && activeTab === 'comments'"
                @click="openTab('comments')"
            >
                <MessageOutlined />
            </button>
        </nav>
    </div>
</template>

<script setup lang="ts">
    import { ref, watch } from 'vue';
    import { MessageOutlined, ScanOutlined } from '@ant-design/icons-vue';

    import Instance from '../Instance/index.vue';
    import QcComments from './QcComments.vue';
    import useQcComments from '../Qc/useQcComments';

    const activeTab = ref<'results' | 'comments'>('results');
    const panelOpen = ref(true);
    const { openCommentsRequest } = useQcComments();
    // 对象或样本批注保存后展示审核卡片，当前选择继续保留。
    watch(openCommentsRequest, () => openTab('comments'));
    const emit = defineEmits<{ (event: 'panel-toggle', open: boolean): void }>();
    // 通知布局让画布使用收起后的空间，右侧只保留页签栏。
    watch(panelOpen, (open) => emit('panel-toggle', open));

    /** 选择页签时同时恢复被关闭的右侧面板。 */
    function openTab(tab: 'results' | 'comments') {
        activeTab.value = tab;
        panelOpen.value = true;
    }
</script>

<style lang="less">
    .pc-editor-operation {
        color: #dce6f5;
        height: 100%;
        display: flex;
        flex-direction: row;
        gap: 0;
        padding: 0;
        overflow: hidden;

        .pc-operation-content {
            display: flex;
            min-width: 0;
            min-height: 0;
            flex: 1;
            flex-direction: column;
            overflow: hidden;
        }

        .pc-operation-content > * {
            flex: 1;
            min-height: 0;
        }

        .pc-operation-tabs {
            display: flex;
            width: 48px;
            flex: 0 0 48px;
            flex-direction: column;
            align-items: center;
            border-left: 1px solid #20314a;
            border-radius: 0 8px 8px 0;
            background: #0f1726;
        }

        .pc-operation-tabs button {
            display: grid;
            width: 36px;
            height: 55px;
            place-items: center;
            border: 1px solid transparent;
            border-radius: 4px;
            background: transparent;
            color: #8798b1;
            cursor: pointer;
            font-size: 19px;
        }

        .pc-operation-tabs button:hover {
            color: #eef4ff;
        }

        .pc-operation-tabs button.pc-operation-tab--active {
            color: #66a8ff;
        }

        .collapse-title {
            font-weight: 600;
            color: #dce6f5;
            font-size: 13px;
        }
    }
    .pc-editor-operation--collapsed .pc-operation-tabs {
        border-left: 0;
        border-radius: 8px;
    }
</style>
