import type { Component } from "vue";
import type {
  ScenarioMessageClient,
  ScenarioMessageClientOptions,
} from "@/views/scenario-iframe/messages/scenario";
import type {
  ScenarioCollectPurpose,
  ScenarioPlatformType,
} from "@/views/scenario-iframe/type";

/** 宿主统一上下文；专属 query 不能修改任务、样本及模式。 */
export interface WorkbenchContext {
  taskId: string;
  itemId: string;
  mode: string;
  locale?: string;
  theme?: "light" | "dark";
}

/** 可选通用列表的数据契约；独立于某个场景的运行时实现。 */
export interface ViewerObject {
  id: string;
  name: string;
  labelId: number | null;
  frameId: number;
  time: number;
}

/** 每项对应一个独立 SDK iframe；通信身份不是实例主键。 */
export interface PanelConfig {
  id: string;
  layoutId: string;
  platformType: ScenarioPlatformType;
  width: number;
  createBy: "init" | { type: "button"; labelKey: string };
  query?: Record<string, string>;
}

/** 布局与必要收集参与者分离，调整展示不改变业务校验。 */
export interface WorkbenchConfig {
  scenarioType: string;
  /** 场景可自行初始化客户端，基座复用该实例创建 iframe。 */
  createClient?: (
    options: ScenarioMessageClientOptions,
  ) => ScenarioMessageClient;
  header: { component: Component };
  viewer: { component: Component; minWidth: number };
  panels: { width: number; items: PanelConfig[] };
  requiredFor: Partial<Record<ScenarioCollectPurpose, string[]>>;
}

/** Viewer 提供的最小场景接线契约；宿主不依赖某个场景的数据结构。 */
export interface SceneController {
  onMessage(message: { type: string; payload?: unknown }): void;
  onAnnotationsRemove(ids: string[]): void;
  onAnnotationActive(id: string | null): void;
  initData?(layoutId: string): void | Promise<void>;
  setTracking(enabled: boolean, onTick: (formatted: string) => void): void;
  destroy(): void;
}
