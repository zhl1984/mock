<template>
    <div class="pc-editor-operation">
        <Results />
        <Classification v-if="hasClassifications" />
        <Instance />
        <!-- <a-collapse v-model:activeKey="state.activeTabs" :bordered="false">
            <a-collapse-panel :showArrow="false" key="classification" header="Classifications">
                <Classification />
            </a-collapse-panel>
            <a-collapse-panel :showArrow="false" key="instance" header="Instances">
                <Instance />
            </a-collapse-panel>
        </a-collapse> -->
    </div>
</template>

<script setup lang="ts">
    import { computed, reactive } from 'vue';
    import { useInjectEditor } from '../../state';

    import Results from './Results/index.vue';
    import Instance from '../Instance/index.vue';
    // import Instance from './Instance/index.vue';
    import Classification from './Classification/index.vue';

    let state = reactive({
        activeTabs: ['instance', 'classification'],
    });
    let editor = useInjectEditor();
    let hasClassifications = computed(() => {
        let frame = editor.getCurrentFrame();
        return (frame?.classifications || []).length > 0;
    });
</script>

<style lang="less">
    .pc-editor-operation {
        color: #dce6f5;
        height: 100%;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 8px;

        .collapse-title {
            font-weight: 600;
            color: #dce6f5;
            font-size: 13px;
        }
    }
</style>
