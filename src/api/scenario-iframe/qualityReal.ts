import { scenarioIframeApi } from "@/views/scenario-iframe/api";
import type { ScenarioIframeQualityRecord } from "@/api/scenario-iframe";
import { validateQualityForm } from "@/views/scenario-iframe/templates/qualityComment";
import type {
  QualityDataSource,
  QualitySession,
  QualitySessionRecord,
} from "@/views/scenario-iframe/layouts/common/qualitySession";

type QualityApi = Pick<
  typeof scenarioIframeApi,
  "saveQualityIssue" | "getQualityRecords"
>;
interface QualityRealOptions {
  api?: QualityApi;
  beforeSave?: (session: QualitySession) => Promise<void>;
}

/** 后端主键必须是安全整数，不把 UUID、轨迹或空字符串强制转成身份。 */
function requireId(
  value: string | number | undefined,
  message: string,
): number {
  const id =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0)
    throw new Error(message);
  return id;
}

/** 历史展示只使用后端字段；后端没有返回帧号，由宿主按对象主键查找。 */
function toRecord(
  row: ScenarioIframeQualityRecord,
  session: QualitySession,
): QualitySessionRecord {
  const itemId = String(row.itemId);
  const objectId = row.annotationObjectId;
  return {
    qcId: String(row.id),
    dataSource: "real",
    taskId: session.taskId,
    qualityTaskId: String(row.qualityTaskId),
    itemId,
    itemName: row.itemName ?? "",
    content: row.description,
    severity: row.issueLevel,
    createdAt: row.createdAt,
    reviewerName: row.createdByName ?? "",
    annotationId: objectId == null ? "" : String(objectId),
    target:
      objectId == null
        ? { scope: "SAMPLE", itemId }
        : {
            scope: "OBJECT",
            objectId,
            objectName: row.annotationObjectName ?? "",
            annotationIds: [objectId],
          },
    location: {
      itemId,
      ...(objectId == null ? {} : { annotationObjectId: String(objectId) }),
      ...(row.trackId ? { trackId: row.trackId } : {}),
    },
  };
}

/** 使用公共场景已定义的真实接口；Mock 开关不参与该数据源。 */
export function createQualityRealDataSource(
  options: QualityRealOptions = {},
): QualityDataSource {
  const api = options.api ?? scenarioIframeApi;
  // 写入已成功但回读失败时，仅重试查询，防止重复创建同一条意见。
  const written = new Map<string, number>();
  const writtenDrafts = new Map<string, string>();
  const pending = new Map<string, Promise<QualitySessionRecord>>();

  /** 验证真实任务身份，标注任务与质检任务不得互相替代。 */
  function qualityTaskId(session: QualitySession) {
    if (session.dataSource !== "real") throw new Error("质检数据源不匹配");
    return requireId(session.qualityTaskId, "缺少有效的质检任务 ID");
  }

  const source: QualityDataSource = {
    /** 对象意见使用 backId；保存返回 ID 后查询记录，避免伪造审核人及时间。 */
    async save(session, form) {
      const existing = pending.get(session.sessionId);
      if (existing) return existing;
      const taskId = qualityTaskId(session);
      if (!session.canCreate || !session.target || validateQualityForm(form))
        throw new Error("质检目标、权限或正文无效");
      const itemId = requireId(session.itemId, "缺少有效的样本 ID");
      const objectId =
        session.target.scope === "OBJECT"
          ? requireId(
              session.location?.annotationObjectId,
              "对象尚未保存或身份未同步，请先保存标注",
            )
          : undefined;
      const target = session.target;
      const draftKey = JSON.stringify([
        taskId,
        itemId,
        objectId,
        form.content.trim(),
        form.severity,
      ]);
      if (
        writtenDrafts.has(session.sessionId) &&
        writtenDrafts.get(session.sessionId) !== draftKey
      )
        throw new Error(
          "原意见已经保存，请恢复原正文完成回读，或关闭后在历史中查看；本次修改未保存",
        );
      const operation = (async () => {
        await options.beforeSave?.(session);
        let id = written.get(session.sessionId);
        if (id === undefined) {
          id = requireId(
            await api.saveQualityIssue(taskId, {
              itemId,
              itemName: session.itemName,
              ...(objectId === undefined
                ? {}
                : {
                    annotationObjectId: objectId,
                    annotationObjectName:
                      target.scope === "OBJECT" ? target.objectName : "",
                    ...(session.location?.trackId
                      ? { trackId: session.location.trackId }
                      : {}),
                  }),
              description: form.content.trim(),
              issueLevel: form.severity,
            }),
            "质检保存响应缺少问题 ID",
          );
          written.set(session.sessionId, id);
          writtenDrafts.set(session.sessionId, draftKey);
        }
        // 接口没有单条详情方法，分页回读直到找到已保存 ID，不能用首屏当全部历史。
        let page = 1;
        while (true) {
          const result = await source.list(session, page, 100);
          const found = result.records.find(
            (record) => record.qcId === String(id),
          );
          if (found) return found;
          if (page * 100 >= result.total || result.records.length === 0) break;
          page += 1;
        }
        throw new Error(
          "质检意见已保存，历史尚未同步；请重试查询，系统不会重复新增",
        );
      })();
      pending.set(session.sessionId, operation);
      try {
        return await operation;
      } finally {
        pending.delete(session.sessionId);
      }
    },
    /** 分页参数直接交给真实接口，列表与总数由服务端提供。 */
    async list(session, page, pageSize) {
      const taskId = qualityTaskId(session);
      if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1
      )
        throw new Error("质检历史分页参数无效");
      const result = await api.getQualityRecords(taskId, {
        pageNo: page,
        pageSize,
      });
      if (!Array.isArray(result?.list) || !Number.isFinite(result.total))
        throw new Error("质检历史响应格式无效");
      return {
        records: result.list.map((row) => toRecord(row, session)),
        total: result.total,
      };
    },
  };
  return source;
}
