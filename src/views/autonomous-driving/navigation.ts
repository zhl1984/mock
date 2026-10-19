import {
  AppstoreOutlined,
  DatabaseOutlined,
  NodeIndexOutlined,
  RobotOutlined,
  ExperimentOutlined,
  DeploymentUnitOutlined,
  AimOutlined,
} from "@ant-design/icons-vue";
import type { ModuleKey } from "./types";
export const basePath = "/scene-dashboard/autonomous-driving";
/** 统一各模块导航，避免统计卡片和菜单使用不同地址。 */
export function modulePath(key: ModuleKey): string {
  return key === "overview" ? basePath : `${basePath}/${key}`;
}
export const navigation = [
  { key: "overview", icon: AppstoreOutlined },
  { key: "assets", icon: DatabaseOutlined },
  { key: "workflows", icon: NodeIndexOutlined },
  { key: "models", icon: RobotOutlined },
  { key: "evaluations", icon: ExperimentOutlined },
  { key: "projects", icon: DeploymentUnitOutlined },
  { key: "tasks", icon: AimOutlined },
] satisfies { key: ModuleKey; icon: typeof AppstoreOutlined }[];
