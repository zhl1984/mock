import { computed, ref, watch } from 'vue';
import { StatusType } from 'pc-editor';
import { useInjectEditor } from '../../state';

/** 将两个既有绘制入口合并到同一个工具，面板状态仅在当前会话生效。 */
export function useCuboidToolPanel(onTool: (name: string) => void) {
    const editor = useInjectEditor();
    const toolbar = ref<HTMLElement>();
    const anchor = ref<HTMLElement>();
    const panelOpen = ref(false);
    const method = computed(() => (editor.state.config.boxMethod === 'AI' ? 'AI' : 'STANDARD'));
    // 加载与弹窗期间不能启动绘制；Create仅允许切换或中断当前绘制。
    const blocked = computed(
        () =>
            ![StatusType.Default, StatusType.Create].includes(editor.state.status) ||
            editor.bsState.saving,
    );

    /** 点击工具打开配置；重复点击仅收起配置，保留已激活的绘制方式。 */
    function handleCuboidTool() {
        if (blocked.value) return;
        if (panelOpen.value) {
            panelOpen.value = false;
            return;
        }
        anchor.value =
            toolbar.value?.querySelector<HTMLElement>('[data-tool="create3DStandardBox"]') ||
            undefined;
        // 当前标签可能为空或为别名，优先解析为现有标签，首次默认第一项。
        const label = editor.getClassType(editor.state.currentClass) || editor.state.classTypes[0];
        if (label) {
            editor.state.currentClass = label.id;
            startDrawing(method.value);
        }
        panelOpen.value = true;
    }

    /** 标签只决定后续新建对象；不重分类当前选择的历史标注。 */
    function handleLabelChange(id: string) {
        if (blocked.value || !editor.getClassType(id)) return;
        editor.state.currentClass = id;
        startDrawing(method.value);
    }

    /** 重新启动原动作，让捕获的手动/自动方式与分段选中状态一致。 */
    function startDrawing(value: 'STANDARD' | 'AI') {
        if (blocked.value || !editor.state.currentClass) return;
        // 原动作在启动时捕获绘制方式，切换前必须取消尚未完成的草图。
        editor.actionManager.stopCurrentAction();
        editor.toggleTranslate(false);
        editor.state.config.activeTranslate = false;
        onTool(value === 'AI' ? 'create3DAIBox' : 'create3DStandardBox');
    }

    /** 面板事件经过类型校验，避免非法值进入绘制配置。 */
    function handleMethodChange(value: 'STANDARD' | 'AI') {
        startDrawing(value);
    }

    /** 工具之间切换先退出草图，移动不受Create状态阻塞。 */
    function handleToolAction(name: string) {
        panelOpen.value = false;
        if (name === 'select' && !blocked.value) {
            onTool(name);
            return;
        }
        if (name === 'translate' && !blocked.value) {
            editor.actionManager.stopCurrentAction();
            // 移动工具是选择操作，重复点击保持移动，不切成无工具状态。
            if (!editor.state.config.activeTranslate) onTool(name);
            return;
        }
        onTool(name);
    }

    /** 点击画布仅收起配置，不终止正在等待绘制点的原动作。 */
    function closePanel() {
        panelOpen.value = false;
    }

    // 图片展开和样本切换时锚点仍在DOM内，因此显式收起避免残留浮层。
    watch(() => editor.state.config.showSingleImgView, closePanel);
    watch(() => editor.state.frames, closePanel);
    // 工具切换时收起配置，Esc取消草图后仍保留当前绘制工具。
    watch(
        () => editor.state.config.active3DBox,
        (active) => {
            if (!active) closePanel();
        },
    );
    watch(blocked, (value) => {
        if (value) closePanel();
    });

    return {
        toolbar,
        anchor,
        panelOpen,
        method,
        blocked,
        handleCuboidTool,
        handleLabelChange,
        handleMethodChange,
        handleToolAction,
        closePanel,
    };
}
