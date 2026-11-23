import { Editor, IConfirmOption, StatusType } from 'pc-editor';
import { Modal } from 'ant-design-vue';
import { createVNode } from 'vue';

/** 确认弹窗沿用编辑器状态切换，外观与对象属性面板统一。 */
export default function injectConfirm(editor: Editor) {
    editor.showConfirm = (config = {} as IConfirmOption) => {
        let { title = '', subTitle = '', okText, okDanger, cancelText, centered } = config;
        editor.state.status = StatusType.Confirm;
        return new Promise<void>((resolve, reject) => {
            Modal.confirm({
                class: 'designer-modal designer-modal--confirm',
                icon: null,
                closable: true,
                title: () => title,
                okText,
                cancelText,
                centered,
                okButtonProps: {
                    danger: okDanger,
                },
                content: () => createVNode('div', null, subTitle),
                onOk() {
                    editor.state.status = StatusType.Default;
                    resolve();
                },
                onCancel() {
                    editor.state.status = StatusType.Default;
                    reject();
                },
            });
        });
    };
}
