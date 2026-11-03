import { Comment, Fragment, Text, isVNode } from "vue";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";

// 只检查承载文本的 HTML 包装，组件、按钮和图片等内容保持原样。
const textElements = new Set([
  "span",
  "strong",
  "b",
  "em",
  "small",
  "p",
  "div",
  "a",
  "time",
]);

/** 判断最终单元格是否只有空文本；忽略 Vue 条件渲染产生的注释节点。 */
function isEmptyTextContent(content: unknown): boolean {
  if (content === null || content === undefined) return true;
  if (typeof content === "string") {
    const text = content.trim();
    return text === "" || text === DEFAULT_EMPTY_TEXT;
  }
  if (Array.isArray(content)) return content.every(isEmptyTextContent);
  if (!isVNode(content)) return false;
  if (content.type === Comment) return true;
  // v-html、DOM 文本属性与事件型元素不由 children 表达，保留其实际内容及行为。
  if (
    content.props &&
    Object.keys(content.props).some(
      (key) =>
        key === "innerHTML" || key === "textContent" || /^on[A-Z]/.test(key),
    )
  ) {
    return false;
  }
  if (
    content.type === Text ||
    content.type === Fragment ||
    (typeof content.type === "string" && textElements.has(content.type))
  ) {
    return isEmptyTextContent(content.children);
  }
  return false;
}

/** 在渲染边界统一空文本占位，不修改记录，并保留有效数值和交互组件。 */
export function normalizeCellText(content: unknown): unknown {
  return isEmptyTextContent(content) ? "-" : content;
}
