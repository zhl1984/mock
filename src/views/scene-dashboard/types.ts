import type { Component } from "vue";

export type SceneStatus = "available" | "coming-soon";

export type CapabilityIconKey =
  | "fusion"
  | "cube"
  | "timeline"
  | "vision"
  | "multimodal"
  | "instruction"
  | "alignment"
  | "agent"
  | "expert"
  | "collaboration"
  | "mining"
  | "benchmark";

export interface SceneDefinition {
  key: string;
  title: string;
  kicker: string;
  description: string;
  image: string;
  status: SceneStatus;
}

export interface CapabilityDefinition {
  key: string;
  title: string;
  description: string;
  icon: CapabilityIconKey;
  /** 入口文案的国际化键；省略时使用“进入工作台”。 */
  actionLabelKey?: string;
  /** 外部能力入口；省略时保留能力介绍提示。 */
  externalUrl?: string;
}

export type CapabilityIconMap = Record<CapabilityIconKey, Component>;
