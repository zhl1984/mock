/** 可跨窗口传递的展示配置，不接收 HTML 或组件。 */
export interface MessageContent {
  title?: string;
  content?: string;
  okText?: string;
  cancelText?: string;
  danger?: boolean;
}
export type MessageKind = "message" | "confirm" | "popover";
export type MessageAction = "confirm" | "cancel" | "closed";
export type MessageStyle = Partial<
  Record<
    | "top"
    | "left"
    | "right"
    | "bottom"
    | "width"
    | "maxWidth"
    | "minWidth"
    | "transform"
    | "color"
    | "backgroundColor"
    | "borderRadius",
    string
  >
>;
export interface MessageConfig {
  kind: MessageKind;
  props: MessageContent;
  style?: MessageStyle;
  duration?: number;
}
export interface MessageView {
  update(value: {
    props?: MessageContent;
    busy?: boolean;
    theme?: string;
    locale?: string;
  }): void;
  close(): void;
  destroy(): void;
}
