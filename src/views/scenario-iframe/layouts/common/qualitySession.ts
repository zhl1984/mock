import type {
  QualityFormData,
  QualityHistoryRecord,
  QualityTarget,
} from "../../templates/qualityComment";

/** 前端通信会话，不是后端 DTO；mock 身份不写入标注持久化字段。 */
export interface QualitySession {
  sessionId: string;
  taskId: string;
  itemId: string;
  itemName: string;
  qualityTaskId: string;
  dataSource: "mock";
  canCreate: boolean;
  target: QualityTarget | null;
  location?: QualityLocation;
}

/** 仅用于现阶段 Mock 调试的定位扩展，非已确认的当前版本接口字段。 */
export interface QualityLocation {
  itemId: string;
  frameId?: string;
  runtimeObjectId?: string;
  annotationObjectId?: string;
  trackId?: string;
}

/** 复用公共历史模型；附加字段仅用于 Mock 上下文和定位调试。 */
export interface QualitySessionRecord extends QualityHistoryRecord {
  dataSource: "mock";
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
