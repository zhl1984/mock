<template>
    <div class="main-class-edit" ref="panel" :style="style" v-show="config.showClassView">
        <EditClass :show-close="true" @drag-start="start" />
    </div>
</template>

<script setup lang="ts">
    import EditClass from '../index.vue';
    import { useInjectEditor } from '../../../state';
    import { IControl } from '../type';
    import { useProvideControl } from '../useControl';
    import { ref } from 'vue';
    import { useDraggablePanel } from '../useDraggablePanel';

    let editor = useInjectEditor();
    let { config } = editor.state;
    const panel = ref<HTMLElement>();
    const { style, start } = useDraggablePanel(panel, () => config.showClassView);

    let control: IControl = {
        needUpdate() {
            return !config.showCheckView;
        },
        close() {
            config.showClassView = false;
        },
        open() {
            config.showClassView = true;
        },
    };
    useProvideControl(control);
</script>

<style lang="less">
    .main-class-edit {
        box-sizing: border-box;
        position: absolute;
        display: flex;
        flex-direction: column;
        right: 10px;
        top: 10px;
        width: 330px;
        max-height: calc(100% - 20px);
        background: var(--pc-property-background, #0b1220);
        border: 1px solid var(--pc-property-border, #20314a);
        border-radius: var(--pc-card-radius, 8px);
        box-shadow: 0 3px 12px rgba(0, 0, 0, 0.18);
        padding: 0;
        text-align: left;
        z-index: 4;
        overflow: hidden;
    }
</style>
