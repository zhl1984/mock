import type { ModelRecord } from "@/views/model-config/types";

/** 原型模型列表数据，接入模型查询接口后由 API 响应替换。 */
export const initialModelRecords: ModelRecord[] = [
  {
    key: "lung",
    name: "肺部结节和验证分级模型",
    status: "notReady",
    endpoint: "https://model-gateway.example.internal/lung-rads/predict",
    description: "用于生产场景中的模型辅助识别。",
    version: "1.0.0",
    confidence: "93.5%",
    labels: [],
  },
  {
    key: "thyroid",
    name: "甲状腺结节分割与征象模型",
    status: "ready",
    endpoint: "https://model-gateway.example.internal/thyroid/predict",
    description: "用于甲状腺结节区域分割、长短径评估与超声征象筛查。",
    version: "1.0.0",
    confidence: "94.0%",
    labels: ["nodule", "thyroid_left", "thyroid_right"],
  },
  {
    key: "vehicle",
    name: "车辆 2D 检测模型",
    status: "notReady",
    endpoint: "https://model-gateway.example.internal/urban-vehicle-2d/predict",
    description: "用于城市道路图像中的车辆、行人等 2D 目标检测。",
    version: "1.0.0",
    confidence: "95.0%",
    labels: ["vehicle", "pedestrian"],
  },
  {
    key: "point-cloud",
    name: "点云 3D 检测模型",
    status: "unsupported",
    endpoint: "https://model-gateway.example.internal/urban-lidar-3d/predict",
    description: "用于点云与相机融合数据中的三维目标检测和轨迹辅助识别。",
    version: "1.0.0",
    confidence: "91.0%",
    labels: ["car_3d", "cyclist_3d", "trajectory"],
  },
];
