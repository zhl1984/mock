import { validateQualityForm } from "@/views/scenario-iframe/templates/qualityComment";
import { generateId } from "@/utils/id";
import type {
  QualityDataSource,
  QualitySession,
  QualitySessionRecord,
} from "@/views/scenario-iframe/layouts/common/qualitySession";

/**
 * 本接口及数据结构仅用于现阶段 Mock 调试，依据场景模块现有约定/Mock；
 * 缺失部分暂参考旧版质检接口，非已确认的当前版本接口。
 * sessionStorage 在同源、同一浏览器标签页的 iframe 间共享；关闭标签页后清除。
 * 仅保存调试意见，不接触 Editor 的对象存储、backId 或真实 API。
 */
export const QUALITY_MOCK_STORAGE_KEY = "scenario-quality-mock-v1";

interface QualityMockOptions {
  /** 开发故障注入，不影响其他请求。 */
  failure?: "save" | "list";
  delayMs?: number;
  /** 延迟结束后、写入前向宿主复核权限及目标，拒绝过期会话。 */
  beforeSave?: (session: QualitySession) => Promise<void>;
}

/** 克隆纯通信记录，调用方编辑详情不会修改历史存储。 */
function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** 存储不可用/损坏时显式失败，不悄悄清空历史或回退真实接口。 */
function readRecords(): QualitySessionRecord[] {
  const stored = sessionStorage.getItem(QUALITY_MOCK_STORAGE_KEY);
  if (stored === null) return [];
  const value: unknown = JSON.parse(stored);
  if (!Array.isArray(value) || !value.every(isStoredRecord)) {
    throw new Error("质检 Mock 数据格式错误，请清除该调试存储后重试");
  }
  return value;
}

/** 检查持久化边界，禁止损坏数据进入列表/详情并造成页面异常。 */
function isStoredRecord(value: unknown): value is QualitySessionRecord {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  const target = row.target as Record<string, unknown> | null;
  return (
    row.dataSource === "mock" &&
    [
      "qcId",
      "taskId",
      "qualityTaskId",
      "itemId",
      "itemName",
      "content",
      "createdAt",
      "reviewerName",
      "annotationId",
    ].every((key) => typeof row[key] === "string") &&
    (row.severity === "MUST_FIX" || row.severity === "SUGGESTION") &&
    Boolean(
      target &&
        ((target.scope === "SAMPLE" && typeof target.itemId === "string") ||
          (target.scope === "OBJECT" &&
            typeof target.objectName === "string" &&
            ["string", "number"].includes(typeof target.objectId) &&
            Array.isArray(target.annotationIds))),
    )
  );
}

/** 新增与查询使用同一命名空间，分页为意见条数，仅为调试约定。 */
export function createQualityMockDataSource(
  options: QualityMockOptions = {},
): QualityDataSource {
  /** 等待可控调试延迟并模拟失败；没有任何网络回退。 */
  async function prepare(operation: "save" | "list") {
    const delay = Math.min(10000, Math.max(0, options.delayMs ?? 0));
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (options.failure === operation)
      throw new Error("质检 Mock 模拟请求失败");
  }
  return {
    /** 保存冻结快照并返回调试主键，服务端正式身份仍待接口确认。 */
    async save(session, form) {
      const snapshot = copy(session);
      const draft = copy(form);
      if (
        !snapshot.canCreate ||
        !snapshot.target ||
        snapshot.dataSource !== "mock" ||
        validateQualityForm(draft)
      ) {
        throw new Error("质检目标、权限或正文无效");
      }
      await prepare("save");
      await options.beforeSave?.(snapshot);
      const record: QualitySessionRecord = {
        ...draft,
        content: draft.content.trim(),
        qcId: `mock-qc-${generateId()}`,
        dataSource: "mock",
        taskId: snapshot.taskId,
        qualityTaskId: snapshot.qualityTaskId,
        itemId: snapshot.itemId,
        itemName: snapshot.itemName,
        target: snapshot.target,
        location: snapshot.location,
        annotationId: snapshot.location?.runtimeObjectId ?? "",
        createdAt: new Date().toISOString(),
        reviewerName: "Mock 调试员",
      };
      // 读取和写回之间无 await，避免同一标签页的顺序保存丢失记录。
      sessionStorage.setItem(
        QUALITY_MOCK_STORAGE_KEY,
        JSON.stringify([record, ...readRecords()]),
      );
      return copy(record);
    },
    /** 任务级历史不按当前样本过滤，两个窗口可回读同一次新增。 */
    async list(session, page, pageSize) {
      await prepare("list");
      if (
        session.dataSource !== "mock" ||
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1
      )
        throw new Error("质检 Mock 查询参数无效");
      const records = readRecords().filter(
        (row) =>
          row.taskId === session.taskId &&
          row.qualityTaskId === session.qualityTaskId,
      );
      return {
        records: copy(records.slice((page - 1) * pageSize, page * pageSize)),
        total: records.length,
      };
    },
  };
}
