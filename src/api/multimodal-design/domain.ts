import type {
  DesignAction,
  DesignState,
  DesignBatch,
  HistoryEntry,
} from "./types";
import { configFingerprint, getConfigIssues } from "./configuration";
import { sampleIsValid } from "./geometry";
import { generateSample, prepareSamples, runTrial } from "./generation";
import { editSample } from "./editing";
export { configFingerprint, getConfigIssues } from "./configuration";
export { sampleIsValid } from "./geometry";
export { createExport } from "./export";
export type { ExportPackage } from "./export";

/**
 * 创建任务时冻结素材范围，视频的全部片段归属同一原视频审核批次。
 * @param state 独立状态副本；只有试跑确认后才会调用。
 * 图片按数量切分，视频按原视频分组；不把片段数误当审核批次数。
 */
function createBatches(state: DesignState): void {
  const config = structuredClone(state.config);
  const samples = prepareSamples(state);
  const groups =
    config.inputMode === "image"
      ? Array.from(
          { length: Math.ceil(samples.length / config.batchSize) },
          (_, index) =>
            samples.slice(
              index * config.batchSize,
              (index + 1) * config.batchSize,
            ),
        )
      : [...new Set(samples.map((sample) => sample.videoId))].map((video) =>
          samples.filter((sample) => sample.videoId === video),
        );
  for (const group of groups) {
    const index = state.batches.length + 1;
    state.batches.push({
      id: `MM-${index.toString().padStart(3, "0")}`,
      name: `${config.projectName} · ${index}`,
      configVersion: state.configVersion,
      config: structuredClone(config),
      status: "ready",
      reviewLevel: 0,
      samples: group,
      rejection: "",
    });
  }
}

/**
 * 在明确的状态白名单内处理生成、停止、审核与返修。
 * @param state 领域事务副本，操作失败时不会写回存储。
 * @param batch 目标批次；使用批次自己的配置快照。
 * @param action 当前操作，重复发布和过期状态转换必须失败。
 */
function mutateBatch(
  state: DesignState,
  batch: DesignBatch,
  action: DesignAction,
): void {
  const allowed = (statuses: DesignBatch["status"][]) => {
    if (!statuses.includes(batch.status)) throw new Error("invalidTransition");
  };
  switch (action.type) {
    case "run":
    case "resume":
      // 原配置续跑沿用已有有效结果，不重置成功样本。
      allowed(action.type === "run" ? ["ready"] : ["stopped"]);
      batch.status = "running";
      break;
    case "stop":
      // 停止只改变运行状态，未完成项与失败项继续保留。
      allowed(["running"]);
      batch.status = "stopped";
      break;
    case "advance": {
      // 逐项处理pending，失败项不会被自动循环重试。
      allowed(["running"]);
      const next = batch.samples.find((sample) => sample.status === "pending");
      if (next) generateSample(next, batch.config);
      if (!batch.samples.some((sample) => sample.status === "pending"))
        batch.status = "generated";
      break;
    }
    case "retry":
      // 校验不通过的success也不算有效成功项，只有问题项重新排队。
      allowed(["generated", "rework", "stopped"]);
      if (
        !batch.samples.some(
          (sample) =>
            sample.status === "failed" || !sampleIsValid(sample, batch.config),
        )
      )
        throw new Error("nothingToRetry");
      batch.samples.forEach((sample) => {
        if (sample.status === "failed" || !sampleIsValid(sample, batch.config))
          sample.status = "pending";
      });
      batch.status = "running";
      break;
    case "simulate-failure": {
      // 设计演示允许显式注入失败；仍保留已有输出供原因检查。
      allowed(["ready", "running", "generated", "rework"]);
      const sample = batch.samples.find(
        (sample) => sample.id === action.sampleId,
      );
      if (!sample) throw new Error("sampleMissing");
      sample.status = "failed";
      sample.error = "simulatedFailure";
      break;
    }
    case "submit-review":
      // 整批通过准入后才进入第一级，返修重提不能继承先前通过层级。
      allowed(["generated", "rework"]);
      if (
        !batch.samples.length ||
        !batch.samples.every((sample) => sampleIsValid(sample, batch.config))
      )
        throw new Error("batchNotReady");
      batch.status = "review";
      batch.reviewLevel = 1;
      break;
    case "approve":
      allowed(["review"]);
      // 审核时的修改仍须满足原规范，不能通过按钮绕过字段及坐标校验。
      if (!batch.samples.every((sample) => sampleIsValid(sample, batch.config)))
        throw new Error("batchNotReady");
      if (batch.reviewLevel < batch.config.reviewLevels) {
        batch.reviewLevel += 1;
        break;
      }
      // 最后一级整批通过后才建立新结果版本，旧版本保持可用。
      batch.status = "published";
      state.published.push({
        id: `result-${state.published.length + 1}`,
        batchId: batch.id,
        project: batch.config.projectName,
        configVersion: batch.configVersion,
        version:
          state.published.filter(
            (result) => result.project === batch.config.projectName,
          ).length + 1,
        publishedAt: new Date().toISOString(),
        config: structuredClone(batch.config),
        samples: structuredClone(batch.samples),
      });
      {
        const result = state.published[state.published.length - 1]!;
        state.sources.push({
          id: result.id,
          name: `${result.project} v${result.version}`,
          project: result.project,
          version: result.version,
          status: "published",
          kind: "multimodal",
          aligned: true,
          inputMode: result.config.inputMode,
          fields: [
            ...result.config.fields.map((field) => field.name),
            ...result.config.categories.map((category) => category.name),
          ],
          samples: structuredClone(result.samples),
        });
      }
      break;
    case "reject":
      // 驳回必须有原因，后续整批从第一级重审。
      allowed(["review"]);
      if (!action.reason.trim()) throw new Error("reasonRequired");
      batch.rejection = action.reason.trim();
      batch.status = "rework";
      batch.reviewLevel = 0;
      break;
    case "edit-sample": {
      // 非法生成结果也允许人工修复，但已发布批次永远不可编辑。
      allowed(["generated", "review", "rework", "stopped"]);
      editSample(batch, action);
      break;
    }
    default:
      throw new Error("invalidTransition");
  }
}

/**
 * 纯函数返回新快照，持久化成功前调用方不会收到半完成状态。
 * @param previous 读取时的完整快照，由API执行CAS防止过期覆盖。
 * @param action 单次业务意图；所有变更连同历史在一个新快照中返回。
 * @returns 原子保存候选；输入快照及其已发布版本不会原地修改。
 */
export function applyDesignAction(
  previous: DesignState,
  action: DesignAction,
): DesignState {
  const state = structuredClone(previous);
  switch (action.type) {
    case "save-config":
      // 变更只影响未来批次，并使旧试跑确认失效。
      if (
        configFingerprint(state.config) !== configFingerprint(action.config)
      ) {
        state.config = structuredClone(action.config);
        state.configVersion += 1;
        state.trial = null;
      }
      break;
    case "trial":
      state.trial = runTrial(state);
      break;
    case "confirm-trial":
      // 旧版无样本的确认不能冒充执行过本轮试跑。
      if (
        !state.trial ||
        state.trial.fingerprint !== configFingerprint(state.config) ||
        state.trial.issues.length ||
        !state.trial.samples?.length ||
        !state.trial.samples.every((sample) =>
          sampleIsValid(sample, state.config),
        )
      )
        throw new Error("trialRequired");
      state.trial.confirmed = true;
      break;
    case "create-batch":
      // 建批再次核对配置与样本，不把按钮可点击作为业务准入。
      if (
        !state.trial?.confirmed ||
        !state.trial.samples?.length ||
        !state.trial.samples.every((sample) =>
          sampleIsValid(sample, state.config),
        ) ||
        state.trial.fingerprint !== configFingerprint(state.config) ||
        getConfigIssues(state.config, state.models, state.sources).length
      )
        throw new Error("trialRequired");
      createBatches(state);
      break;
    default: {
      const batch = state.batches.find((item) => item.id === action.batchId);
      if (!batch) throw new Error("batchMissing");
      mutateBatch(state, batch, action);
    }
  }
  state.revision += 1;
  // 每次编辑记录该批次自己的原值、新值和范围；审核层级取操作前事实。
  if (action.type !== "advance") {
    const before =
      "batchId" in action
        ? previous.batches.find((batch) => batch.id === action.batchId)
        : undefined;
    const after = before
      ? state.batches.find((batch) => batch.id === before.id)
      : undefined;
    const event: HistoryEntry = {
      id: `event-${state.revision}`,
      at: new Date().toISOString(),
      action: action.type,
      actor: before
        ? action.type === "approve" ||
          action.type === "reject" ||
          (action.type === "edit-sample" && before.status === "review")
          ? before.config.reviewers[before.reviewLevel - 1]!
          : action.type === "edit-sample"
            ? before.config.annotator
            : before.config.owner
        : state.config.owner,
      batchId: before?.id ?? "",
      configVersion: before?.configVersion ?? state.configVersion,
    };
    // 审核人员和层级取操作前快照，不能记录为推进后的下一层。
    if (before) event.reviewLevel = before.reviewLevel;
    if (action.type === "reject") event.reason = action.reason.trim();
    if (action.type === "edit-sample" && before && after) {
      event.scope = action.scope;
      // 当前帧和整片段操作不使用输入range，历史必须记实际生效的范围。
      const currentIndex = before.samples.findIndex(
        (sample) => sample.id === action.sample.id,
      );
      const current = before.samples[currentIndex]!;
      const indices = before.samples.flatMap((sample, index) =>
        sample.clipId === current.clipId && sample.videoId === current.videoId
          ? [index]
          : [],
      );
      event.range =
        action.scope === "range"
          ? [...action.range]
          : action.scope === "frame"
            ? [currentIndex, currentIndex]
            : [indices[0]!, indices[indices.length - 1]!];
      event.changes = before.samples.flatMap((sample, index) => {
        const updated = after.samples[index]!;
        return JSON.stringify(sample) === JSON.stringify(updated)
          ? []
          : [
              {
                sampleId: sample.id,
                before: structuredClone(sample),
                after: structuredClone(updated),
              },
            ];
      });
    }
    state.history.push(event);
    // 最后一级通过事件也属于发布事实，必须在记录完成后冻结到结果版本。
    if (action.type === "approve" && after?.status === "published") {
      state.published[state.published.length - 1]!.history = structuredClone(
        state.history.filter((item) => item.batchId === after.id),
      );
    }
  }
  return state;
}
