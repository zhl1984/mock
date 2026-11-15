import type {
  QualityFormData,
  QualityHistoryRecord,
  QualityTarget,
} from "../../templates/qualityComment";

/** 前端通信会话，不是后端 DTO；真实与 Mock 数据源显式区分。 */
export interface QualitySession {
  sessionId: string;
  taskId: string;
  itemId: string;
  itemName: string;
  qualityTaskId: string;
  dataSource: "mock" | "real";
  canCreate: boolean;
  target: QualityTarget | null;
  location?: QualityLocation;
}

/** 宿主定位提示，不作为后端 DTO；真实对象定位只使用服务端主键。 */
export interface QualityLocation {
  itemId: string;
  frameId?: string;
  runtimeObjectId?: string;
  annotationObjectId?: string;
  trackId?: string;
}

/** 复用公共历史模型；附加字段用于宿主上下文校验和定位。 */
export interface QualitySessionRecord extends QualityHistoryRecord {
  dataSource: "mock" | "real";
  taskId: string;
  qualityTaskId: string;
  itemId: string;
  itemName: string;
  location?: QualityLocation;
}

/** Panel 只消费业务记录；临时存储与未来请求映射留在 API 层。 */
export interface QualityDataSource {
  save(
    session: QualitySession,
    form: QualityFormData,
  ): Promise<QualitySessionRecord>;
  list(
    session: QualitySession,
    page: number,
    pageSize: number,
  ): Promise<{
    records: QualitySessionRecord[];
    total: number;
  }>;
}

/** 请求结果只表示宿主实际动作，不将缺失目标视为成功。 */
export interface QualityActionResult {
  sessionId: string;
  requestId: string;
  status: "success" | "unavailable" | "failed";
}
