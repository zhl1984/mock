<template>
    <a-modal
        :wrapClassName="modalClassName"
        :centered="isHelpModal"
        v-model:visible="state.visible"
        :title="state.title"
        :width="state.option.width"
        :footer="null"
        :destroyOnClose="true"
        :closable="state.option.closable"
        @cancel="onModalCancel"
    >
        <template #closeIcon><CloseCircleOutlined /></template>
        <component
            v-if="state.modalName && modals[state.modalName]"
            :is="modals[state.modalName]"
            :data="state.modalData"
            :open="state.visible"
            @ok="onOk"
            @cancel="onCancel"
            ref="child"
        ></component>
    </a-modal>
</template>

<script setup lang="ts">
    import { computed, reactive, ref } from 'vue';
    import { CloseCircleOutlined } from '@ant-design/icons-vue';
    import type { Component } from 'vue';
    import { StatusType } from 'pc-editor';
    import { useInjectEditor } from '../../state';
    import injectConfirm from './Confirm';
    import injectMessage from './Message';

    const modals: Record<string, Component> = {};
    // ***************Props and Emits***************
    // const emit = defineEmits(['close']);
    // let props = defineProps(['data']);
    // *********************************************

    interface IChild {
        valid: () => Promise<boolean>;
        getData: () => any;
    }

    let editor = useInjectEditor();
    let okCallBack: any = null;
    let cancelCallBack: any = null;
    // let modalData: any = undefined;
    let child = ref<IChild>({} as IChild);
    let state = reactive({
        visible: false,
        title: '',
        modalName: '',
        modalData: undefined as any,
        option: {
            width: 520,
            closable: true,
        },
    });

    // 各类弹窗复用对象属性面板的外观，帮助内容保留原有专属样式。
    const isHelpModal = computed(() => state.modalName === 'ModelHelp');
    const modalClassName = computed(() =>
        isHelpModal.value ? 'designer-modal base-modal pc-help-modal' : 'designer-modal base-modal',
    );

    injectConfirm(editor);
    injectMessage(editor);

    function onOk() {
        console.log('onOk');
        okCallBack && okCallBack();
    }

    function onModalCancel() {
        console.log('onModalCancel');
        cancelCallBack && cancelCallBack();
    }

    function onCancel() {
        console.log('onCancel');
        cancelCallBack && cancelCallBack();
    }

    function close() {
        state.visible = false;
    }

    function show() {
        state.visible = true;
    }

    editor.registerModal = (name: string, modal: Component) => {
        modals[name] = modal;
    };

    editor.showModal = (name, option = { title: '' }) => {
        if (name === false) {
            state.visible = false;
            return Promise.resolve();
        }

        let modal = modals[name];
        editor.state.status = StatusType.Modal;
        return new Promise((resolve, reject) => {
            if (!modal) return reject({ msg: ` modal ${name} not exist` });

            state.modalData = option.data;
            state.modalName = name;
            state.title = option.title;
            state.option.width = option.width || 520;
            state.option.closable = typeof option.closable === 'boolean' ? option.closable : true;

            show();
            okCallBack = async () => {
                let data = null;
                let valid = false;

                try {
                    valid = await child.value.valid();
                } catch (e) {
                    console.log(e);
                    valid = false;
                }

                if (valid) {
                    try {
                        data = child.value.getData();
                    } catch (e) {
                        console.log(e);
                        return;
                    }

                    editor.state.status = StatusType.Default;
                    close();
                    resolve(data);
                }
            };
            cancelCallBack = () => {
                state.modalName = '';
                close();
                editor.state.status = StatusType.Default;
                reject({ msg: 'cancel' });
            };
        });
    };
</script>

<style lang="less">
    // Modal浮层挂到body，限定专属类以免帮助皮肤污染其他业务弹窗。
    .pc-help-modal {
        --pch-bg: #0f1726;
        --pch-row: #111c2d;
        --pch-key: #14243a;
        --pch-border: #2a405d;
        --pch-text: #dce6f5;
        --pch-muted: #8798b1;
        color-scheme: dark;
        font-family: Avenir, Helvetica, Arial, sans-serif;
        font-size: 0.875rem;
        line-height: 22px;
        font-weight: 400;
    }
    .pc-help-modal .ant-modal {
        max-width: calc(100vw - 48px);
        padding-bottom: 0;
    }
    .pc-help-modal .ant-modal-content {
        padding: 0;
        overflow: hidden;
        border-radius: 8px;
        background: var(--pch-bg);
        color: var(--pch-text);
    }
    .pc-help-modal .ant-modal-header {
        padding: 16px 12px 16px 12px;
        margin: 0;
        border-bottom: 1px solid var(--pch-border);
        background: transparent;
    }
    .pc-help-modal .ant-modal-title,
    .pc-help-modal .ant-modal-close {
        color: var(--pch-text);
    }
    // 两个工程的Ant Design版本不同，显式对齐2D标题与关闭区的实际尺寸。
    .pc-help-modal .ant-modal-title {
        font-size: 1rem;
        font-weight: 600;
        line-height: 24px;
    }
    .pc-help-modal .ant-modal-close {
        top: 17px;
        right: 12px;
        width: 22px;
        height: 22px;
        border-radius: 4px;
    }
    .pc-help-modal .ant-modal-close-x {
        width: 22px;
        height: 22px;
        font-size: 1rem;
        line-height: 22px;
    }
    .pc-help-modal .ant-modal-body {
        padding: 24px 12px 24px 12px;
    }
</style>
