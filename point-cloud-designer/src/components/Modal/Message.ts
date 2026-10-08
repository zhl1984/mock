import { h } from 'vue';
import { CloseOutlined } from '@ant-design/icons-vue';
import { Editor, IMessageOption, MsgType } from 'pc-editor';
import { message } from 'ant-design-vue';
import { truncateMessage } from './messageUtils';

message.config({
    maxCount: 1,
    duration: 3,
    top: '72px',
});

export default function injectMessage(editor: Editor) {
    editor.showMsg = (type: MsgType, msg: string, option?: IMessageOption) => {
        const content = option?.maxLength ? truncateMessage(msg, option.maxLength) : msg;
        if (!option?.persistent) {
            message[type](content);
            return;
        }

        let closeMessage: (() => void) | undefined;
        const contentNode = h(
            'span',
            {
                style: {
                    display: 'inline-flex',
                    alignItems: 'flex-start',
                    maxWidth: 'min(720px, calc(100vw - 120px))',
                },
            },
            [
                h(
                    'span',
                    {
                        style: {
                            whiteSpace: 'pre-line',
                            overflowWrap: 'anywhere',
                            textAlign: 'left',
                        },
                    },
                    content,
                ),
                option.closable
                    ? h(
                          'button',
                          {
                              type: 'button',
                              title: '关闭',
                              'aria-label': '关闭',
                              style: {
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  marginLeft: '12px',
                                  padding: '2px',
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'inherit',
                                  cursor: 'pointer',
                              },
                              onClick: () => closeMessage?.(),
                          },
                          [h(CloseOutlined)],
                      )
                    : null,
            ],
        );
        closeMessage = message.open({
            type,
            content: contentNode,
            duration: 0,
        });
    };
}
