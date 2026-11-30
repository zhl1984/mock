import {
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  shallowRef,
  type InjectionKey,
  type ShallowRef,
} from "vue";
import { getImageAnnotationTemplateColors } from "@/api/image-annotation-skeleton";
import { getImageAnnotationLabelColor } from "./labelColors";
import type { ImageAnnotationResult } from "./types";

type LabelColor = { id: string; label: string; color: string };
type ColorTarget =
  | string
  | LabelColor
  | Pick<ImageAnnotationResult, "label" | "skeleton">;
interface LabelColors {
  labels: ShallowRef<LabelColor[]>;
  refresh: () => Promise<void>;
}
const colorKey: InjectionKey<LabelColors> = Symbol("2d-template-label-colors");

/** 工作台拥有配色会话，卸载后自然释放；不把颜色加载写进标注及撤销历史。 */
export function provideAnnotationLabelColors(fixedLabels?: LabelColor[]) {
  const labels = shallowRef<LabelColor[]>(fixedLabels ?? []);
  let requestVersion = 0;
  const state: LabelColors = {
    labels,
    async refresh() {
      // 独立工作台的类别和颜色来自页面配置，无需读取2D项目模板。
      if (fixedLabels) return;
      const version = ++requestVersion;
      try {
        const next = await getImageAnnotationTemplateColors();
        if (version === requestVersion) labels.value = next;
      } catch (error) {
        // 模板故障只保留已有颜色，独立骨骼面板继续负责展示模板加载错误。
        console.warn("2D label colors could not be refreshed", error);
      }
    },
  };
  provide(colorKey, state);
  // 配色刷新与样本初始化独立，模板请求失败不会中断工作台挂载。
  const refreshOnFocus = () => void state.refresh();
  onMounted(() => {
    refreshOnFocus();
    window.addEventListener("focus", refreshOnFocus);
  });
  onBeforeUnmount(() => {
    requestVersion++;
    window.removeEventListener("focus", refreshOnFocus);
  });
  return {
    ...state,
    getColor: (target: ColorTarget) => resolveColor(target, state),
  };
}

/** ID优先，名称次之；旧骨骼快照兜底。独立/医疗调用不依赖模板上下文。 */
export function useAnnotationLabelColors() {
  const context = inject(colorKey, undefined);
  return {
    getColor: (target: ColorTarget) => resolveColor(target, context),
    refresh: context?.refresh,
  };
}

/** 所有标签级展示共用此解析，骨骼点边自身配色不经过此入口。 */
function resolveColor(target: ColorTarget, context?: LabelColors): string {
  const item = typeof target === "string" ? undefined : target;
  const option = item && "color" in item ? item : undefined;
  const result = item && "skeleton" in item ? item : undefined;
  const labelId = option?.id ?? result?.skeleton?.labelId;
  const label = typeof target === "string" ? target : target.label;
  const colors = context?.labels.value ?? [];
  const template =
    (labelId && colors.find((item) => item.id === labelId)) ||
    colors.find((item) => item.label === label);
  return (
    template?.color ||
    option?.color ||
    result?.skeleton?.color ||
    getImageAnnotationLabelColor(label)
  );
}
