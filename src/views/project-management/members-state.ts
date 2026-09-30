import { computed, onScopeDispose, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  getQualityPlanDetailApi,
  getQualityPlanErrorMessage,
  type QualityPlan,
} from "@/api/quality-plan";
import { useMemberStore, type MemberTreeNode } from "@/stores/member";
import { useScenarioStore } from "@/stores/scenario";
import type {
  ProjectFormDraft,
  ProjectMemberForm,
  ProjectModalMode,
} from "./types";

export interface MemberSelectTreeNode {
  children?: MemberSelectTreeNode[];
  disableCheckbox?: boolean;
  key: number | string;
  selectable?: boolean;
  title: string;
}

/** 仅在页面隐藏空组；带命名空间的组 key 不会与数字成员 ID 冲突。 */
export function toMemberSelectTree(
  nodes: readonly MemberTreeNode[],
): MemberSelectTreeNode[] {
  return nodes.flatMap((node): MemberSelectTreeNode[] => {
    if (node.nodeType === "member")
      return [{ key: node.key, title: node.label }];
    const children = toMemberSelectTree(node.children);
    return children.length
      ? [
          {
            key: `group-${node.key}`,
            title: node.label,
            selectable: false,
            children,
          },
        ]
      : [];
  });
}

/** 负责人树只允许勾选成员；分组保留展示，但复选框禁用。 */
export function toOwnerCheckTree(
  nodes: readonly MemberSelectTreeNode[],
): MemberSelectTreeNode[] {
  return nodes.map((node) =>
    node.children?.length
      ? {
          ...node,
          disableCheckbox: true,
          children: toOwnerCheckTree(node.children),
        }
      : node,
  );
}

/** 复制数组，避免父级草稿与本地选择共享可变引用。 */
function cloneMemberForm(value: ProjectMemberForm): ProjectMemberForm {
  return {
    annotatorUserIds: [...value.annotatorUserIds],
    qualityUserIds: Object.fromEntries(
      Object.entries(value.qualityUserIds).map(([key, ids]) => [key, [...ids]]),
    ),
  };
}

/**
 * 管理成员环节、真实候选加载及连续页面的单向草稿同步。
 * props 是父级只读业务上下文，emitUpdate 仅接收独立可提交快照。
 * 加载失败保留本地分配，重试成功后再按方案清理失效环节。
 * 不改变成员角色，也不向全局 Store 写入页面的选择状态。
 */
export function useProjectMembers(
  props: {
    mode: ProjectModalMode;
    modelValue: ProjectMemberForm;
    draft: ProjectFormDraft;
    ownerUserId: number | undefined;
  },
  emitUpdate: (value: ProjectMemberForm) => void,
  emitOwnerUpdate: (value: number | undefined) => void,
) {
  const { t } = useI18n();
  const memberStore = useMemberStore();
  const scenarioStore = useScenarioStore();
  const form = reactive(cloneMemberForm(props.modelValue));
  const loading = ref(false);
  const ready = ref(false);
  const loadError = ref("");
  const validationAttempted = ref(false);
  const qualityPlan = ref<QualityPlan | null>(null);
  const activeFlow = ref("owner");
  // appliedPlanId 仅在有效响应后更新，失败响应不能改变分配归属。
  // undefined 表示尚未应用方案；null 表示有效的无质检方案。
  let requestVersion = 0;
  let appliedPlanId: number | null | undefined;

  // 父级回显只写入本地，不反向 emit；用户交互和加载成功才发布草稿。
  watch(
    () => props.modelValue,
    (value) => Object.assign(form, cloneMemberForm(value)),
    { deep: true },
  );
  // 所有环节共享真实全员树，角色过滤继续留给 Store 的其他调用方。
  const treeData = computed(() => toMemberSelectTree(memberStore.tree));
  const ownerTreeData = computed(() => toOwnerCheckTree(treeData.value));
  // 当前成员集合决定提交有效性，不能仅凭数字类型接受外部回填的 ID。
  const validMemberIds = computed(
    () => new Set(memberStore.members.map((member) => member.id)),
  );
  const qualityLevels = computed(() => qualityPlan.value?.levels ?? []);
  // 层级名称和序号均来自方案，未选中的环节不影响其他环节分配。
  const activeQualityLevel = computed(() =>
    qualityLevels.value.find(
      (level) => `quality-${level.levelOrder}` === activeFlow.value,
    ),
  );
  const disabled = computed(
    () => props.mode === "view" || !ready.value || loading.value,
  );

  // 负责人单选与多选环节共用真实候选，单独回写基础草稿且不计入成员人数。
  const ownerIds = computed<Array<string | number>>({
    get: () =>
      typeof props.ownerUserId === "number" ? [props.ownerUserId] : [],
    set: (ids) => {
      if (disabled.value) return;
      const ownerId = ids.find(
        (id): id is number =>
          typeof id === "number" && validMemberIds.value.has(id),
      );
      emitOwnerUpdate(ownerId);
    },
  });
  // 成员刷新后失效的负责人不能满足必选校验，也不能显示为已完成环节。
  const ownerSelectedCount = computed(() =>
    typeof props.ownerUserId === "number" &&
    validMemberIds.value.has(props.ownerUserId)
      ? 1
      : 0,
  );

  /** 树回调会包含组 key；仅保留候选中的真实数字成员 ID 并去重。 */
  function sanitizeIds(ids: readonly (string | number)[]): number[] {
    return [
      ...new Set(
        ids.filter(
          (id): id is number =>
            typeof id === "number" && validMemberIds.value.has(id),
        ),
      ),
    ];
  }

  /** 输出当前有效层级和成员，避免隐藏层级或已失效 ID 进入创建参数。 */
  function getForm(): ProjectMemberForm {
    return {
      annotatorUserIds: sanitizeIds(form.annotatorUserIds),
      qualityUserIds: Object.fromEntries(
        qualityLevels.value.map((level) => [
          String(level.levelOrder),
          sanitizeIds(form.qualityUserIds[String(level.levelOrder)] ?? []),
        ]),
      ),
    };
  }

  /** 发布独立快照；只读页面不修改父级回显数据。 */
  function publishForm(): void {
    if (props.mode !== "view") emitUpdate(getForm());
  }

  // a-tree 的级联全选/半选保持原生行为，仅在写入时移除组节点。
  const activeIds = computed<Array<string | number>>({
    get: () =>
      activeFlow.value === "owner"
        ? ownerIds.value
        : activeFlow.value === "annotator"
          ? form.annotatorUserIds
          : (form.qualityUserIds[
              String(activeQualityLevel.value?.levelOrder)
            ] ?? []),
    set: (value) => {
      // 加载期间及查看模式不接受残留树事件。
      if (disabled.value) return;
      if (activeFlow.value === "owner") {
        ownerIds.value = value;
        return;
      }
      const ids = sanitizeIds(value);
      if (activeFlow.value === "annotator") form.annotatorUserIds = ids;
      else if (activeQualityLevel.value)
        form.qualityUserIds[String(activeQualityLevel.value.levelOrder)] = ids;
      publishForm();
    },
  });
  // 统计按环节累加，同一成员参与多个质检级别时分别计数。
  const summaryLevels = computed(() =>
    qualityLevels.value.map((level) => ({
      level: level.levelOrder,
      name: level.name,
      count: sanitizeIds(form.qualityUserIds[String(level.levelOrder)] ?? [])
        .length,
    })),
  );
  const annotatorCount = computed(
    () => sanitizeIds(form.annotatorUserIds).length,
  );
  const qualitySelectedCount = computed(() =>
    summaryLevels.value.reduce((count, level) => count + level.count, 0),
  );
  // 只在尝试提交后标红缺人环节，首次进入不将空表单误报为错误。
  const flowItems = computed(() =>
    [
      {
        key: "owner",
        label: t("projectManagement.modal.members.owner"),
        count: ownerSelectedCount.value,
      },
      {
        key: "annotator",
        label: t("projectManagement.modal.members.annotators"),
        count: annotatorCount.value,
      },
      ...summaryLevels.value.map((level) => ({
        key: `quality-${level.level}`,
        label: level.name,
        count: level.count,
      })),
    ].map((item) => ({
      ...item,
      classes: {
        "pm-flow-item--active": activeFlow.value === item.key,
        "pm-flow-item--error": validationAttempted.value && !item.count,
      },
    })),
  );
  const activeTitle = computed(
    () => flowItems.value.find((item) => item.key === activeFlow.value)?.label,
  );
  // 校验启动后随选择实时更新，避免修复选择后保留过期错误。
  const validationError = computed(() => {
    if (!validationAttempted.value) return "";
    if (loading.value)
      return t("projectManagement.modal.members.loadingRequired");
    if (loadError.value) return loadError.value;
    if (!ready.value) return t("projectManagement.modal.members.sceneRequired");
    if (!ownerSelectedCount.value)
      return t("projectManagement.modal.members.ownerRequired");
    if (!annotatorCount.value)
      return t("projectManagement.modal.members.annotatorRequired");
    const emptyLevel = summaryLevels.value.find((level) => !level.count);
    return emptyLevel
      ? t("projectManagement.modal.members.qualityRequired", {
          levelName: emptyLevel.name,
        })
      : "";
  });

  /**
   * 初始化依赖并按最新场景加载质量方案。
   * 序号同时覆盖成功、失败和 finally，防止旧请求关闭新请求的加载态。
   * 两个 Store 保持原有真实来源和并发复用；本地仅查询方案详情。
   * 场景不存在是依赖错误，不降级成允许跳过质检的空方案。
   */
  async function loadMemberContext(): Promise<void> {
    const version = ++requestVersion;
    const sceneId = props.draft.scene.sceneId;
    loading.value = true;
    ready.value = false;
    loadError.value = "";
    qualityPlan.value = null;
    try {
      await Promise.all([memberStore.initialize(), scenarioStore.initialize()]);
      if (version !== requestVersion) return;
      // 未选场景是待配置状态，不等同于有效的无质检方案。
      if (sceneId === undefined) {
        if (appliedPlanId !== undefined) form.qualityUserIds = {};
        appliedPlanId = undefined;
        if (activeFlow.value !== "owner") activeFlow.value = "annotator";
        publishForm();
        return;
      }
      const scene = scenarioStore.scenarios.find(
        (item) => item.sceneId === sceneId,
      );
      if (!scene)
        throw new Error(t("projectManagement.modal.members.sceneUnavailable"));
      const planId = scene.qualityPlanId ?? null;
      const plan =
        planId === null ? null : await getQualityPlanDetailApi(planId);
      if (version !== requestVersion) return;
      // 仅首次回显或同方案复用分配；不同方案即使序号相同也不能沿用。
      const previousQuality =
        appliedPlanId === undefined || appliedPlanId === planId
          ? form.qualityUserIds
          : {};
      qualityPlan.value = plan;
      form.qualityUserIds = Object.fromEntries(
        (plan?.levels ?? []).map((level) => [
          String(level.levelOrder),
          sanitizeIds(previousQuality[String(level.levelOrder)] ?? []),
        ]),
      );
      form.annotatorUserIds = sanitizeIds(form.annotatorUserIds);
      appliedPlanId = planId;
      if (!flowItems.value.some((item) => item.key === activeFlow.value))
        activeFlow.value = "annotator";
      ready.value = true;
      publishForm();
    } catch (error) {
      if (version !== requestVersion) return;
      loadError.value = getQualityPlanErrorMessage(
        error,
        t("projectManagement.modal.members.loadFailed"),
      );
    } finally {
      if (version === requestVersion) loading.value = false;
    }
  }

  /**
   * 负责人勾选在界面上是复选框，写入时仍只保留一个真实成员。
   * 勾选新成员会替换上一次；取消勾选则清空。分组 key 在这里被丢弃。
   */
  function handleOwnerCheck(checked: boolean, key: string | number): void {
    if (typeof key !== "number") return;
    ownerIds.value = checked ? [key] : [];
  }

  /** 阻止未就绪及缺人的提交，并切换至首个缺失环节。 */
  async function validate(): Promise<void> {
    validationAttempted.value = true;
    if (!validationError.value) {
      // 提交会临时切为 view 锁定输入；显式校验仍须同步清洗快照，避免父草稿残留失效 ID。
      emitUpdate(getForm());
      return;
    }
    const emptyFlow = flowItems.value.find((item) => !item.count);
    if (emptyFlow) activeFlow.value = emptyFlow.key;
    throw new Error(validationError.value);
  }

  /** 环节切换只影响展示，不清空其他环节已选成员。 */
  function handleFlowChange(key: string): void {
    activeFlow.value = key;
  }

  // 连续页面场景变化或同场景配置刷新时重新加载；Vue 在卸载时清理 watcher。
  watch(
    () => [
      props.draft.scene.sceneId,
      scenarioStore.scenarios.find(
        (scene) => scene.sceneId === props.draft.scene.sceneId,
      )?.qualityPlanId,
    ],
    loadMemberContext,
    { immediate: true },
  );
  // 不取消共享 Store 请求，只失效本组件请求，避免影响其他消费者。
  onScopeDispose(() => {
    requestVersion += 1;
  });

  return {
    activeFlow,
    activeIds,
    activeTitle,
    annotatorCount,
    disabled,
    flowItems,
    getForm,
    handleFlowChange,
    handleOwnerCheck,
    loadError,
    loadMemberContext,
    loading,
    ownerIds,
    ownerTreeData,
    qualitySelectedCount,
    summaryLevels,
    treeData,
    validate,
    validationError,
  };
}
