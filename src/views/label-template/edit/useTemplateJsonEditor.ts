import { computed, onBeforeUnmount, ref, watch } from "vue";
import { message, Modal } from "ant-design-vue";
import { i18n } from "@/locales";
import { TemplateContractError } from "@/api/label-template/codec";
import type { useTemplateEditor } from "./useTemplateEditor";
import {
  parseTemplateJson,
  serializeTemplateJson,
  TemplateJsonError,
} from "./template-json";

/** JSON 文本仅为输入缓冲，解析成功后整体写回同一编辑草稿，不单独保存。 */
export function useTemplateJsonEditor(
  editor: ReturnType<typeof useTemplateEditor>,
) {
  const mode = ref<"edit" | "json">("edit");
  const jsonText = ref("");
  const jsonError = ref("");
  const confirming = ref(false);
  let cancelConfirmation: (() => void) | undefined;
  // 请求提交或确认关闭期间冻结输入，防止确认内容与最终应用内容不一致。
  const busy = computed(() => editor.saving.value || confirming.value);

  /** 仅在进入 JSON 或保存成功后回填，输入中的错误文本不被自动覆盖。 */
  function refreshText(): boolean {
    if (!editor.draft.value) return false;
    try {
      jsonText.value = serializeTemplateJson(editor.draft.value);
      jsonError.value = "";
      return true;
    } catch (error) {
      // 表单中尚未能序列化的配置也给出位置，避免模式按钮触发未处理异常。
      jsonError.value =
        error instanceof TemplateContractError
          ? i18n.global.t(`labelTemplate.editor.jsonErrors.${error.kind}`, {
              path: error.path,
            })
          : i18n.global.t("labelTemplate.editor.jsonErrors.structure", {
              path: "$",
            });
      message.error(jsonError.value);
      return false;
    }
  }

  /** 复用模型页关闭确认规则；取消和离开页面均解除等待，不应用旧配置。 */
  function confirmClose(): Promise<boolean> {
    confirming.value = true;
    return new Promise<boolean>((resolve) => {
      const confirmation = Modal.confirm({
        centered: true,
        width: 520,
        title: i18n.global.t("labelTemplate.editor.closeMatchingTitle"),
        content: i18n.global.t("labelTemplate.editor.closeMatchingDescription"),
        okText: i18n.global.t("labelTemplate.editor.confirmCloseMatching"),
        cancelText: i18n.global.t("labelTemplate.actions.cancel"),
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
        afterClose: () => resolve(false),
      });
      cancelConfirmation = () => {
        confirmation.destroy();
        resolve(false);
      };
    }).finally(() => {
      confirming.value = false;
      cancelConfirmation = undefined;
    });
  }

  /** 语法和结构通过才更新草稿；未填完的业务字段可继续在可视化表单中完善。 */
  async function applyJson(): Promise<boolean> {
    if (!editor.draft.value || busy.value || editor.loading.value) return false;
    jsonError.value = "";
    const current = editor.draft.value;
    try {
      const input = parseTemplateJson(jsonText.value, current);
      if (
        current.modelMatched &&
        !input.modelMatched &&
        !(await confirmClose())
      )
        return false;
      // 弹窗期间切换路由时，解析出的旧模板不能覆盖新页面。
      if (editor.draft.value !== current || editor.saving.value) return false;
      editor.applyJsonDraft(input);
      return true;
    } catch (error) {
      jsonError.value =
        error instanceof TemplateJsonError
          ? i18n.global.t(error.messageKey, { path: error.path })
          : i18n.global.t("labelTemplate.editor.jsonErrors.structure", {
              path: "$",
            });
      message.error(jsonError.value);
      return false;
    }
  }

  /** 受控切换：非法 JSON 保留原文和当前模式，正常切换不发起保存请求。 */
  async function changeMode(next: "edit" | "json") {
    if (busy.value || next === mode.value || !editor.draft.value) return;
    if (next === "edit" && !(await applyJson())) return;
    if (next === "json" && !refreshText()) return;
    jsonError.value = "";
    editor.issue.value = undefined;
    mode.value = next;
  }

  /** 路由加载时清理文本及页外确认框；卸载时也防止迟到确认修改旧草稿。 */
  function reset() {
    cancelConfirmation?.();
    mode.value = "edit";
    jsonText.value = "";
    jsonError.value = "";
  }
  // 详情加载先清空草稿，监听 ID 在此时复位；监听随组件卸载自动释放。
  watch(() => editor.draft.value?.id, reset);
  onBeforeUnmount(reset);
  return {
    mode,
    jsonText,
    jsonError,
    busy,
    refreshText,
    applyJson,
    changeMode,
  };
}
