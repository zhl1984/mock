import { computed, ref, watch, type Ref } from "vue";
import utils from "@/utils";
import { createDefaultAnnotationAttributes } from "./annotationAttributes";
import {
  createCenterLine,
  createGuideLine,
  createSingleCenterLine,
  hasDerivedGeometry,
  pointBounds,
  resizeCenterLine,
} from "./centerLine";
import { isGuideHandleScales, sampleGuideLine } from "./guideLine";
import {
  synchronizeTrackAttributes,
  type AttributeSyncOptions,
} from "./attributeSync";
import { getLabelDisplayFields, type LabelDisplayField } from "./labelDisplay";
import {
  normalizeSequenceMasks,
  overwriteSequenceMasks,
} from "./maskComposition";
import {
  canInterpolateTrack,
  compatibleGeometry,
  createSequence,
  interpolateTrack,
  projectSequence,
  projectMotionPaths,
  selectedTrackResult,
} from "./sequence";
import { createInitialImageAnnotationResults } from "./mock-data";
import type {
  AnnotationLineRange,
  AnnotationSequence,
  AnnotationTrack,
  ImageAnnotationGeometry,
  ImageAnnotationResult,
} from "./types";

/**
 * 样本独立保存轨迹及撤回历史，选择跨帧保留但不跨样本延续。
 * frame只决定画布投影；轨迹本体始终包含所有已标注帧。
 * 不在当前帧的选中对象可查看属性，但不得投影为当前帧几何。
 */
export function useAnnotationSequence(
  sampleId: Ref<string>,
  frame: Ref<number>,
  initialResults: () => ImageAnnotationResult[] = createInitialImageAnnotationResults,
) {
  const sequence = ref(createSequence(initialResults()));
  const history = ref<AnnotationSequence[]>([]);
  const redoHistory = ref<AnnotationSequence[]>([]);
  const selectedResultId = ref<string>();
  const sessions = new Map<
    string,
    {
      sequence: AnnotationSequence;
      history: AnnotationSequence[];
      redo: AnnotationSequence[];
    }
  >();
  const results = computed(() => projectSequence(sequence.value, frame.value));
  // 前后相邻帧只作视觉参考，不合并进当前结果、选择集合或撤回历史。
  const previousResults = computed(() =>
    frame.value > 1 ? projectSequence(sequence.value, frame.value - 1) : [],
  );
  const nextResults = computed(() =>
    projectSequence(sequence.value, frame.value + 1),
  );
  // 全程轨迹独立于当前帧，包含全部已有关键帧及插值帧，不触发资源加载。
  const motionPaths = computed(() => projectMotionPaths(sequence.value));
  const selectedTrack = computed(() =>
    sequence.value.tracks.find((track) => track.id === selectedResultId.value),
  );
  const selectedResult = computed(
    () =>
      selectedTrackResult(selectedTrack.value, frame.value) ??
      sequence.value.globals.find(
        (result) => result.id === selectedResultId.value,
      ),
  );
  // 列表严格使用当前帧投影；跨帧选中轨迹只供时间轴关联，不补入列表。
  const panelResults = results;
  const keyframes = computed(() =>
    Object.keys(selectedTrack.value?.keyframes ?? {}).map(Number),
  );
  const interpolatedFrames = computed(() =>
    Object.keys(selectedTrack.value?.interpolated ?? {}).map(Number),
  );
  const canInterpolate = computed(() =>
    canInterpolateTrack(selectedTrack.value),
  );
  const isKeyframe = computed(() =>
    Boolean(selectedTrack.value?.keyframes[frame.value]),
  );
  const canToggleKeyframe = computed(() =>
    Boolean(
      selectedTrack.value &&
        (selectedTrack.value.keyframes[frame.value] ||
          selectedTrack.value.interpolated[frame.value]),
    ),
  );

  watch(
    sampleId,
    (next, previous) => {
      // 保存整个会话而不是当前帧，切回后仍可撤回此前的插帧操作。
      sessions.set(previous, {
        sequence: sequence.value,
        history: history.value,
        redo: redoHistory.value,
      });
      const saved = sessions.get(next);
      sequence.value = saved?.sequence ?? createSequence(initialResults());
      history.value = saved?.history ?? [];
      redoHistory.value = saved?.redo ?? [];
      selectedResultId.value = undefined;
    },
    { flush: "sync" },
  );

  /**
   * 每次操作整体替换轨迹，历史快照保留关键帧和插值帧。
   * 快照中的嵌套对象不可原地修改，避免后续编辑污染撤回结果。
   * 新编辑清空重做栈，保证操作历史是一条连续路径。
   */
  function commit(
    next: AnnotationSequence,
    winner?: ImageAnnotationResult,
  ): void {
    // 像素主对象和被覆盖对象同批提交，撤销不能留下两份重叠区域。
    if (winner) next = overwriteSequenceMasks(next, frame.value, winner);
    history.value = [...history.value, sequence.value];
    redoHistory.value = [];
    sequence.value = next;
  }

  /**
   * 新帧绘制关联选中轨迹；同帧已有关键帧则创建新对象。
   * 插值帧允许手工重绘，重绘后提升为关键帧，其他插帧保留至主动重算。
   * 自动关联继承对象属性，几何必须使用本帧新绘制的坐标。
   * 不兼容绘制返回undefined，调用方负责提示且不写入历史。
   */
  function createResult(
    input: Omit<ImageAnnotationResult, "id" | "order">,
  ): ImageAnnotationResult | undefined {
    const track = selectedTrack.value;
    const target = selectedResult.value;
    // Mask 仅关联同标签的像素轨迹；面板改选标签后必须新建，不能改写原对象类型。
    const associate =
      track &&
      target &&
      !track.keyframes[frame.value] &&
      (input.shape !== "mask" ||
        (target.shape === "mask" && target.label === input.label));
    const order = associate
      ? target.order
      : Math.max(
          0,
          ...sequence.value.tracks
            .map((item) => selectedTrackResult(item, frame.value))
            .filter((item) => item?.label === input.label)
            .map((item) => item!.order),
        ) + 1;
    const created = {
      ...createDefaultAnnotationAttributes(input.label),
      ...input,
      id: associate ? track.id : utils.createUUID(),
      order,
    };
    if (associate) {
      // 不插值的图元允许逐帧重绘轮廓，多边形的顶点数量无需与上一帧相同。
      const manualGeometry =
        (target.shape === "mask" || target.shape === "polygon") &&
        target.shape === created.shape;
      if (!manualGeometry && !compatibleGeometry(target, created)) return;
      const attributeDefaults = createDefaultAnnotationAttributes(target.label);
      Object.assign(created, {
        id: target.id,
        label: target.label,
        order: target.order,
        labelName: target.labelName,
        ...attributeDefaults,
        occlusion: target.occlusion ?? attributeDefaults.occlusion,
        licensePlate: target.licensePlate ?? attributeDefaults.licensePlate,
        openDoors: target.openDoors ?? attributeDefaults.openDoors,
        wearsMask: target.wearsMask ?? attributeDefaults.wearsMask,
        wearsHelmet: target.wearsHelmet ?? attributeDefaults.wearsHelmet,
      });
      // 只移除当前帧的插值副本，其他帧在用户再次插帧前继续可见。
      const interpolated = { ...track.interpolated };
      delete interpolated[frame.value];
      commit(
        {
          ...sequence.value,
          tracks: sequence.value.tracks.map((item) =>
            item.id === track.id
              ? {
                  ...item,
                  keyframes: { ...item.keyframes, [frame.value]: created },
                  interpolated,
                }
              : item,
          ),
        },
        created,
      );
    } else {
      commit(
        {
          ...sequence.value,
          tracks: [
            ...sequence.value.tracks,
            {
              id: created.id,
              keyframes: { [frame.value]: created },
              interpolated: {},
            },
          ],
        },
        created,
      );
    }
    selectedResultId.value = created.id;
    return created;
  }

  /** AI 结果独立新建轨迹并整体提交，不能因当前选择误关联或逐个产生撤销记录。 */
  function addAiResults(
    inputs: Array<Omit<ImageAnnotationResult, "id" | "order">>,
  ): ImageAnnotationResult[] {
    if (!inputs.length) return [];
    const orders = new Map<string, number>();
    for (const track of sequence.value.tracks) {
      const result = selectedTrackResult(track, frame.value);
      if (result)
        orders.set(
          result.label,
          Math.max(orders.get(result.label) ?? 0, result.order),
        );
    }
    const created = inputs.map((input) => {
      const order = (orders.get(input.label) ?? 0) + 1;
      orders.set(input.label, order);
      return {
        ...createDefaultAnnotationAttributes(input.label),
        ...input,
        id: utils.createUUID(),
        order,
      };
    });
    let next = sequence.value;
    // 分割结果与画刷共用后画覆盖规则；整批只形成一次可撤销的修改。
    for (const result of created) {
      next = {
        ...next,
        tracks: [
          ...next.tracks,
          {
            id: result.id,
            keyframes: { [frame.value]: result },
            interpolated: {},
          },
        ],
      };
      if (result.shape === "mask")
        next = overwriteSequenceMasks(next, frame.value, result);
    }
    commit(next);
    selectedResultId.value = created[0]?.id;
    return created;
  }

  /** 粘贴按源身份检测当前帧冲突，不受当前选中对象影响；一次提交包含Mask覆盖。 */
  function pasteResult(
    source: ImageAnnotationResult,
  ): ImageAnnotationResult | undefined {
    if (source.isGlobalTag || hasDerivedGeometry(source)) return;
    const track = sequence.value.tracks.find((item) => item.id === source.id);
    // 隐藏结果也占用身份；跨帧空缺才可复用轨迹，不覆盖现有手工或插值结果。
    const reuse =
      track &&
      !track.keyframes[frame.value] &&
      !track.interpolated[frame.value];
    const order = reuse
      ? source.order
      : Math.max(
          0,
          ...sequence.value.tracks
            .map((item) => selectedTrackResult(item, frame.value))
            .filter((item) => item?.label === source.label)
            .map((item) => item!.order),
        ) + 1;
    const created = {
      ...utils.cloneDeep(source),
      id: reuse ? source.id : utils.createUUID(),
      order,
      labelName: reuse ? source.labelName : undefined,
      visible: true,
      isAiSuggestion: false,
    };
    commit(
      {
        ...sequence.value,
        tracks: reuse
          ? sequence.value.tracks.map((item) =>
              item.id === track.id
                ? {
                    ...item,
                    keyframes: { ...item.keyframes, [frame.value]: created },
                  }
                : item,
            )
          : [
              ...sequence.value.tracks,
              {
                id: created.id,
                keyframes: { [frame.value]: created },
                interpolated: {},
              },
            ],
      },
      created,
    );
    selectedResultId.value = created.id;
    return created;
  }

  /**
   * 拖拽几何只写入当前帧，不复用对象级属性更新，避免污染其他关键帧。
   * 编辑插值帧后提升为手工关键帧，其他帧保留，等待用户主动插帧重算。
   * 仅接受当前可见对象，一次提交即一次历史快照，保持全局标签只读。
   */
  function updateGeometry(
    id: string,
    geometry: ImageAnnotationGeometry,
  ): boolean {
    const current = results.value.find(
      (result) => result.id === id && result.visible && !result.isGlobalTag,
    );
    const track = sequence.value.tracks.find((item) => item.id === id);
    if (current?.guideLineSource && track) {
      const source = current.guideLineSource;
      const scales = geometry.guideLineSource?.handleScales;
      if (!isGuideHandleScales(scales)) return false;
      const [first, second] = source.boundaryIds.map(
        (boundaryId) =>
          results.value.find((result) => result.id === boundaryId)?.points,
      );
      if (!first || !second) return false;
      const points = createGuideLine(
        first,
        second,
        source.imageAspectRatio,
        scales,
      );
      if (!points.length) return false;
      commitGeometry(track, {
        ...current,
        ...pointBounds(sampleGuideLine(points), 3),
        points,
        guideLineSource: { ...source, handleScales: scales },
      });
      return true;
    }
    if (
      !current ||
      !track ||
      geometry.guideLineSource !== undefined ||
      hasDerivedGeometry(current) ||
      (geometry.rotation !== undefined &&
        (!Number.isFinite(geometry.rotation) ||
          (current.shape && current.shape !== "rectangle"))) ||
      ![geometry.x, geometry.y, geometry.width, geometry.height].every(
        Number.isFinite,
      ) ||
      geometry.width <= 0 ||
      geometry.height <= 0
    )
      return false;
    commitGeometry(track, {
      ...current,
      ...geometry,
      // 历史矩形可能省略形状，首次旋转后显式保存矩形类型。
      ...(geometry.rotation !== undefined && { shape: "rectangle" }),
    });
    return true;
  }

  /** 根据现有基线更新单边中心线的位置和配置。 */
  function updateSingleCenterLine(
    id: string,
    settings: Pick<
      NonNullable<ImageAnnotationResult["singleCenterLineSource"]>,
      "side" | "distance"
    >,
  ): boolean {
    const track = sequence.value.tracks.find((item) => item.id === id);
    const current = track?.keyframes[frame.value];
    const source = current?.singleCenterLineSource;
    if (
      !track ||
      !current ||
      !source ||
      !Number.isFinite(settings.distance) ||
      settings.distance < 0 ||
      (settings.side !== "left" && settings.side !== "right")
    )
      return false;
    if (source.distance === settings.distance && source.side === settings.side)
      return false;
    const baseline = results.value.find(
      (item) => item.id === source.boundaryId,
    );
    if (!baseline?.points) return false;
    const next = { ...source, ...settings };
    const points = createSingleCenterLine(baseline.points, next);
    if (points.length < 2) return false;
    commitGeometry(track, {
      ...current,
      ...pointBounds(points, 3),
      points,
      singleCenterLineSource: next,
    });
    return true;
  }

  /** 调整中心线来源范围，并同步重算关联的引导线。 */
  function updateCenterLineRanges(
    id: string,
    ranges: AnnotationLineRange[],
  ): boolean {
    const track = sequence.value.tracks.find((item) => item.id === id);
    const result = track?.keyframes[frame.value];
    if (!track || !result?.visible) return false;
    const edited = resizeCenterLine(result, ranges, results.value);
    if (!edited) return false;
    commitGeometry(track, edited);
    return true;
  }

  /** 提升当前帧并重算依赖的派生线，共用本次编辑的撤销记录。 */
  function commitGeometry(
    track: AnnotationTrack,
    edited: ImageAnnotationResult,
  ): void {
    const id = track.id;
    const interpolated = { ...track.interpolated };
    delete interpolated[frame.value];
    const boundaries = new Map(
      results.value.map((result) => [result.id, result]),
    );
    boundaries.set(id, edited);
    const changedIds = new Set([id]);
    // 先更新中心线，再更新引用中心线的引导线，所有变化共用一次撤销。
    for (const kind of [
      "centerLineSource",
      "singleCenterLineSource",
      "guideLineSource",
    ] as const) {
      for (const item of sequence.value.tracks) {
        const result = item.keyframes[frame.value];
        if (!result) continue;
        let points;
        if (kind === "singleCenterLineSource") {
          const source = result.singleCenterLineSource;
          if (!source || !changedIds.has(source.boundaryId)) continue;
          const baseline = boundaries.get(source.boundaryId)?.points;
          if (!baseline) continue;
          points = createSingleCenterLine(baseline, source);
        } else {
          const source = result[kind];
          if (!source?.boundaryIds.some((sourceId) => changedIds.has(sourceId)))
            continue;
          const first = boundaries.get(source.boundaryIds[0])?.points;
          const second = boundaries.get(source.boundaryIds[1])?.points;
          if (!first || !second) continue;
          points =
            kind === "guideLineSource"
              ? createGuideLine(
                  first,
                  second,
                  source.imageAspectRatio,
                  result.guideLineSource?.handleScales,
                )
              : createCenterLine(
                  first,
                  second,
                  source.imageAspectRatio,
                  result.centerLineSource?.ranges,
                );
        }
        const guide = kind === "guideLineSource";
        if (points.length < 2) continue;
        boundaries.set(item.id, {
          ...result,
          points,
          ...pointBounds(guide ? sampleGuideLine(points) : points, 3),
        });
        changedIds.add(item.id);
      }
    }
    const tracks = sequence.value.tracks.map((item) =>
      changedIds.has(item.id)
        ? {
            ...item,
            keyframes: {
              ...item.keyframes,
              [frame.value]: boundaries.get(item.id)!,
            },
            interpolated: item.id === id ? interpolated : item.interpolated,
          }
        : item,
    );
    commit({ ...sequence.value, tracks }, edited);
  }

  /**
   * 可见性等对象级状态同步现有帧；表单属性改用updateFrameAttributes。
   * 保留各帧独立坐标和稳定ID，详情编辑不会凭空增加关键帧。
   */
  function updateResult(
    id: string,
    patch: Partial<ImageAnnotationResult>,
  ): void {
    const updateFrames = (frames: Record<number, ImageAnnotationResult>) =>
      Object.fromEntries(
        Object.entries(frames).map(([key, result]) => [
          key,
          { ...result, ...patch, id: result.id },
        ]),
      );
    commit({
      globals: sequence.value.globals.map((result) =>
        result.id === id ? { ...result, ...patch, id } : result,
      ),
      tracks: sequence.value.tracks.map((track) =>
        track.id === id
          ? {
              ...track,
              keyframes: updateFrames(track.keyframes),
              interpolated: updateFrames(track.interpolated),
            }
          : track,
      ),
    });
  }

  /** 类型和名称保持轨迹共享；其余普通属性只写当前帧，插帧身份保持原样。 */
  function updateFrameAttributes(
    id: string,
    patch: Partial<ImageAnnotationResult>,
  ): boolean {
    const global = sequence.value.globals.find((item) => item.id === id);
    if (global) {
      updateResult(id, patch);
      return true;
    }
    const track = sequence.value.tracks.find((item) => item.id === id);
    const current =
      track?.keyframes[frame.value] ?? track?.interpolated[frame.value];
    if (!track || !current) return false;
    // 表单不能写入坐标或trackID；显式undefined保留以支持清空旧类别属性。
    const fields = new Set([
      ...getLabelDisplayFields(current.label),
      ...getLabelDisplayFields(patch.label ?? current.label),
    ]);
    const attributes = Object.fromEntries(
      Object.entries(patch).filter(
        ([key]) =>
          // 骨骼点状态是当前帧固定属性，不作为画布标签字段或轨迹共享身份。
          fields.has(key as LabelDisplayField) ||
          (key === "skeletonPointStates" && current.shape === "skeleton"),
      ),
    );
    const identity = Object.fromEntries(
      Object.entries(attributes).filter(
        ([key]) => key === "label" || key === "labelName",
      ),
    );
    // 切换类别时重置各帧旧类别属性；普通字段编辑不得泄漏到其他帧。
    const updateFrames = (frames: Record<number, ImageAnnotationResult>) =>
      Object.fromEntries(
        Object.entries(frames).map(([key, result]) => {
          const reset =
            patch.label !== undefined && patch.label !== result.label
              ? {
                  ...Object.fromEntries(
                    getLabelDisplayFields(result.label)
                      .filter(
                        (field) => field !== "label" && field !== "labelName",
                      )
                      .map((field) => [field, undefined]),
                  ),
                  ...createDefaultAnnotationAttributes(patch.label),
                }
              : {};
          return [
            key,
            {
              ...result,
              ...identity,
              ...reset,
              ...(Number(key) === frame.value ? attributes : {}),
            },
          ];
        }),
      );
    const nextTrack = {
      ...track,
      keyframes: updateFrames(track.keyframes),
      interpolated: updateFrames(track.interpolated),
    };
    if (utils.isEqual(nextTrack, track)) return false;
    commit({
      ...sequence.value,
      tracks: sequence.value.tracks.map((item) =>
        item.id === id ? nextTrack : item,
      ),
    });
    return true;
  }

  /** 一次批量同步仅提交一份完整轨迹快照，撤销/重做覆盖全部目标帧。 */
  function syncAttributes(
    id: string,
    options: AttributeSyncOptions,
    totalFrames: number,
  ) {
    const result = synchronizeTrackAttributes(
      sequence.value,
      id,
      frame.value,
      totalFrames,
      options,
    );
    if (result.sequence !== sequence.value) commit(result.sequence);
    return result;
  }

  /** 按帧追踪被删来源，连带移除依赖中心线的引导线。 */
  function removeTrackGeometry(
    id: string,
    frameNumber?: number,
  ): AnnotationTrack[] {
    let tracks = sequence.value.tracks;
    const pending = [{ id, frameNumber }];
    for (const removal of pending) {
      tracks = tracks.flatMap((track) => {
        let removed = false;
        const remaining = (frames: AnnotationTrack["keyframes"]) =>
          Object.fromEntries(
            Object.entries(frames).filter(([key, result]) => {
              const resultFrame = Number(key);
              if (
                removal.frameNumber !== undefined &&
                resultFrame !== removal.frameNumber
              )
                return true;
              const source = result.centerLineSource ?? result.guideLineSource;
              if (
                track.id !== removal.id &&
                result.singleCenterLineSource?.boundaryId !== removal.id &&
                !source?.boundaryIds.includes(removal.id)
              )
                return true;
              if (track.id !== removal.id)
                pending.push({ id: track.id, frameNumber: resultFrame });
              removed = true;
              return false;
            }),
          );
        const keyframes = remaining(track.keyframes);
        const interpolated = remaining(track.interpolated);
        if (!removed) return [track];
        return Object.keys(keyframes).length || Object.keys(interpolated).length
          ? [{ ...track, keyframes, interpolated }]
          : [];
      });
    }
    return tracks;
  }

  /** 删除当前帧的对象与派生线，共用一次撤回记录。 */
  function deleteResult(id: string): boolean {
    const track = sequence.value.tracks.find((item) => item.id === id);
    if (
      !track ||
      (!track.keyframes[frame.value] && !track.interpolated[frame.value])
    )
      return false;
    commit({
      ...sequence.value,
      tracks: removeTrackGeometry(id, frame.value),
    });
    if (!selectedResult.value) selectedResultId.value = undefined;
    return true;
  }

  /** 时间轴确认后删除完整轨迹，全部帧作为一次可撤销操作。 */
  function deleteTrack(id: string): boolean {
    if (!sequence.value.tracks.some((track) => track.id === id)) return false;
    commit({
      ...sequence.value,
      tracks: removeTrackGeometry(id),
    });
    if (!selectedResult.value) selectedResultId.value = undefined;
    return true;
  }

  /** 清空当前样本全部帧并重置全局属性，整次清除只形成一条撤回记录。 */
  function clearResults(): void {
    const empty = createSequence(initialResults());
    if (!utils.isEqual(sequence.value, empty)) commit(empty);
    selectedResultId.value = undefined;
  }

  /**
   * 分组可见性一次写入全部轨迹，确保一次撤回恢复整个分组。
   * 包括未出现在当前帧的对象，防止切帧后分组可见性不一致。
   */
  function updateGroupVisibility(label: string, visible: boolean): void {
    const update = (result: ImageAnnotationResult) =>
      result.label === label ? { ...result, visible } : result;
    const frames = (items: Record<number, ImageAnnotationResult>) =>
      Object.fromEntries(
        Object.entries(items).map(([key, result]) => [key, update(result)]),
      );
    commit({
      globals: sequence.value.globals.map(update),
      tracks: sequence.value.tracks.map((track) => ({
        ...track,
        keyframes: frames(track.keyframes),
        interpolated: frames(track.interpolated),
      })),
    });
  }

  /**
   * 一次插帧形成一个撤回步骤，端点及其他对象保持不变。
   * 当前没有选中兼容轨迹时不生成空操作历史。
   */
  function interpolate(): void {
    if (!canInterpolate.value) return;
    commit({
      ...sequence.value,
      tracks: sequence.value.tracks.map((track) =>
        track.id === selectedResultId.value ? interpolateTrack(track) : track,
      ),
    });
  }

  /** 只切换当前几何的关键帧标记，取消标记保留几何及对象身份。 */
  function setKeyframe(enabled: boolean): void {
    const track = selectedTrack.value;
    if (!track || !canToggleKeyframe.value || enabled === isKeyframe.value)
      return;
    const keyframes = { ...track.keyframes };
    const interpolated = { ...track.interpolated };
    const geometry = keyframes[frame.value] ?? interpolated[frame.value];
    // 在两类集合之间移动，避免取消勾选被解释为删除标注。
    if (enabled) {
      keyframes[frame.value] = geometry;
      delete interpolated[frame.value];
    } else {
      interpolated[frame.value] = geometry;
      delete keyframes[frame.value];
    }
    commit({
      ...sequence.value,
      tracks: sequence.value.tracks.map((item) =>
        item.id === track.id ? { ...item, keyframes, interpolated } : item,
      ),
    });
  }

  /** 从文件快照恢复完整轨迹，不把重新加载当作一次用户编辑。 */
  function restore(saved: AnnotationSequence): void {
    sequence.value = normalizeSequenceMasks(utils.cloneDeep(saved));
    history.value = [];
    redoHistory.value = [];
    selectedResultId.value = undefined;
  }

  /** 撤回整个跨帧操作；被撤回的新对象同时清除选择。 */
  function undo(): void {
    const previous = history.value[history.value.length - 1];
    if (!previous) return;
    redoHistory.value = [...redoHistory.value, sequence.value];
    history.value = history.value.slice(0, -1);
    sequence.value = previous;
    if (!selectedResult.value) selectedResultId.value = undefined;
  }

  /** 恢复完整轨迹快照，而非仅恢复当前帧的投影结果。 */
  function redo(): void {
    const next = redoHistory.value[redoHistory.value.length - 1];
    if (!next) return;
    history.value = [...history.value, sequence.value];
    redoHistory.value = redoHistory.value.slice(0, -1);
    sequence.value = next;
  }

  return {
    sequence,
    restore,
    results,
    previousResults,
    nextResults,
    motionPaths,
    panelResults,
    selectedResultId,
    selectedResult,
    keyframes,
    interpolatedFrames,
    history,
    redoHistory,
    canInterpolate,
    isKeyframe,
    canToggleKeyframe,
    setKeyframe,
    createResult,
    addAiResults,
    pasteResult,
    updateResult,
    updateFrameAttributes,
    syncAttributes,
    deleteResult,
    deleteTrack,
    clearResults,
    updateGeometry,
    updateSingleCenterLine,
    updateCenterLineRanges,
    updateGroupVisibility,
    interpolate,
    undo,
    redo,
  };
}
