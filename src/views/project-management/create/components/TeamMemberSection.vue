<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { getQualityPlanDetailApi } from "@/api/quality-plan";
import type { QualityPlanLevel } from "@/api/quality-plan";
import { useMemberStore } from "@/stores/member";
import {
  toMemberSelectTree,
  type MemberSelectTreeNode,
} from "@/views/project-management/members-state";

const props = defineProps<{
  /** 模块 4 选中的质检方案 id；为空时本模块仅展示选择方案提示。 */
  qualityPlanId?: number;
  /**
   * 编辑模式的审核员初始选择：仅方案详情首次加载成功时用于回填各层级勾选，
   * 此后不再读取（创建流程不传，层级行为与原设计一致）。
   */
  initialQualityUserIds?: Record<string, number[]>;
}>();

const { t } = useI18n();
const memberStore = useMemberStore();

// 选择状态经 defineModel 提升到页面草稿：提交流程统一校验与聚合，模块内不再自存副本。
// 标注员选中的成员 id 集合；审核员按层级 levelOrder 分组保存。
const annotatorIds = defineModel<number[]>("annotatorUserIds", {
  default: () => [],
});
const reviewerIdsByLevel = defineModel<Record<string, number[]>>(
  "qualityUserIds",
  { default: () => ({}) },
);
// 当前方案详情的层级列表：整体替换更新，不做嵌套修改。
const planLevels = shallowRef<QualityPlanLevel[]>([]);
const detailLoading = ref(false);
const detailFailed = ref(false);
const memberLoadFailed = ref(false);
let disposed = false;
// 请求序号：仅最新一次详情请求允许回写状态，防止快速切换方案时旧响应覆盖新方案。
let detailRequestSeq = 0;
// 编辑初始选择是否已消费：仅在方案详情首次加载成功时回填一次。
let initialSelectionApplied = false;

// 成员候选加载中：直接映射全局成员 store 的加载阶段。
const memberLoading = computed(() => memberStore.status === "loading");

// 全员候选树：与旧版成员模块一致使用全部成员（不按角色过滤），空分组隐藏。
const memberTreeData = computed(() => toMemberSelectTree(memberStore.tree));

// 当前成员集合决定可写入的 id，树回调中的组 key 一律丢弃。
const validMemberIds = computed(
  () => new Set(memberStore.members.map((member) => member.id)),
);

// 标注员已选成员集合，用于在审核员树中禁选。
const annotatorIdSet = computed(() => new Set(annotatorIds.value));

// 审核员树：在全员树上把标注员已选成员标记为禁选，其余保持可勾选与级联。
const reviewerTreeData = computed(() =>
  disableAnnotatorMembers(memberTreeData.value, annotatorIdSet.value),
);

// 层级展示模型：标题由层级名拼接，选中集合与勾选回调按层级 key 绑定，
// 避免模板内书写内联箭头函数与索引取值表达式。
const reviewerLevels = computed(() =>
  planLevels.value.map((level) => {
    const levelKey = String(level.levelOrder);
    return {
      draftKey: level.draftKey,
      selectedIds: reviewerIdsByLevel.value[levelKey] ?? [],
      title: t("projectManagement.create.memberArea.reviewerTitle", {
        name: level.name,
      }),
      onCheck: (checked: Array<number | string>) =>
        handleReviewerCheck(levelKey, checked),
    };
  }),
);

// 模块卡片列数：标注员固定占 1 列；审核层级（详情加载中以占位卡计入）按数量追加。
// 列数随模块数量取 1～3，保证模块数少时卡片保持 400px 完整宽度，不被固定列平分压缩。
const gridClass = computed(() => {
  const extra =
    props.qualityPlanId !== undefined && detailLoading.value
      ? 1
      : reviewerLevels.value.length;
  return `tms-grid--${Math.min(1 + extra, 3)}`;
});

/** 递归禁选指定成员：分组节点保持级联勾选能力，仅成员叶子按集合禁用。 */
function disableAnnotatorMembers(
  nodes: readonly MemberSelectTreeNode[],
  excluded: ReadonlySet<number>,
): MemberSelectTreeNode[] {
  return nodes.map((node) => {
    // 分组节点递归处理子级，不整组禁用，避免影响未互斥成员的勾选。
    if (node.children?.length) {
      return {
        ...node,
        children: disableAnnotatorMembers(node.children, excluded),
      };
    }
    // 组 key 为字符串不会进入集合；命中集合的成员叶子禁用复选框。
    return excluded.has(node.key as number)
      ? { ...node, disableCheckbox: true }
      : node;
  });
}

/** 树勾选回调会包含组 key；仅保留当前候选中的真实成员 ID 并去重。 */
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

/** 标注员勾选：写回有效成员 id，并把本次新增的标注员从所有审核层级移除。 */
function handleAnnotatorCheck(checked: Array<number | string>): void {
  const previousIds = annotatorIds.value;
  const ids = sanitizeIds(checked);
  annotatorIds.value = ids;
  // 互斥规则：成员一旦成为标注员，不允许再出现在任何审核模块中。
  const added = new Set(ids.filter((id) => !previousIds.includes(id)));
  if (!added.size) return;
  const next: Record<string, number[]> = {};
  for (const [levelKey, levelIds] of Object.entries(reviewerIdsByLevel.value)) {
    next[levelKey] = levelIds.filter((id) => !added.has(id));
  }
  reviewerIdsByLevel.value = next;
}

/** 审核员勾选：按层级 levelOrder 写回该层级的有效成员 id。 */
function handleReviewerCheck(
  levelKey: string,
  checked: Array<number | string>,
): void {
  reviewerIdsByLevel.value = {
    ...reviewerIdsByLevel.value,
    [levelKey]: sanitizeIds(checked),
  };
}

/** 等待成员 store 初始化；失败时在本模块展示提示，支持手动重试。 */
async function loadMembers(): Promise<void> {
  memberLoadFailed.value = false;
  try {
    await memberStore.initialize();
  } catch {
    // 组件已卸载时不再回写提示状态，避免过期错误。
    if (!disposed) memberLoadFailed.value = true;
  }
}

/** 按方案 id 加载详情并重建审核层级；成功前保留空层级占位。 */
async function loadPlanDetail(planId: number): Promise<void> {
  const requestSeq = ++detailRequestSeq;
  detailLoading.value = true;
  detailFailed.value = false;
  try {
    const detail = await getQualityPlanDetailApi(planId);
    // 过期响应（期间又切换了方案或组件已卸载）直接丢弃，不回写状态。
    if (disposed || requestSeq !== detailRequestSeq) return;
    planLevels.value = detail.levels;
    // 编辑模式首次加载成功时用调用方下发的初始选择回填；此后沿用当前选择
    // （重试不丢勾选，切换方案由 watch 先清空），并按方案层级重建完整 key 集合，
    // 页面据此按层级校验必选，无需再读方案详情。
    // 三元而非 `!flag && value`：类型收窄为 Record | undefined，避免 boolean 分支无法按 key 索引。
    const initialSelection = initialSelectionApplied
      ? undefined
      : props.initialQualityUserIds;
    initialSelectionApplied = true;
    const selectionSource = initialSelection ?? reviewerIdsByLevel.value;
    reviewerIdsByLevel.value = Object.fromEntries(
      detail.levels.map((level) => {
        const levelKey = String(level.levelOrder);
        // 仅保留方案层级内已有 key 的选择，避免异常数据混入其他层级。
        return [levelKey, [...(selectionSource[levelKey] ?? [])]];
      }),
    );
  } catch {
    // 详情加载失败保留空层级，展示错误提示与重试入口。
    if (!disposed && requestSeq === detailRequestSeq) {
      planLevels.value = [];
      detailFailed.value = true;
    }
  } finally {
    if (!disposed && requestSeq === detailRequestSeq)
      detailLoading.value = false;
  }
}

/** 详情加载失败后的重试：重新请求当前选中的方案详情。 */
function handleDetailRetry(): void {
  if (props.qualityPlanId === undefined) return;
  void loadPlanDetail(props.qualityPlanId);
}

// 方案选择变化：清空审核员选择（不同方案的层级不沿用），再按需加载详情。
watch(
  () => props.qualityPlanId,
  (planId) => {
    reviewerIdsByLevel.value = {};
    planLevels.value = [];
    if (planId === undefined) return;
    void loadPlanDetail(planId);
  },
  { immediate: true },
);

// Store 获取时已自动懒加载，这里再等待一次以捕获失败状态供提示与重试。
onMounted(() => {
  void loadMembers();
});
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <div class="team-member-section">
    <!-- 成员候选加载失败时提供重试；不阻断方案详情的加载。 -->
    <a-alert
      v-if="memberLoadFailed"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.memberArea.memberLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadMembers">{{
          t("projectManagement.create.retry")
        }}</a-button>
      </template>
    </a-alert>
    <!-- 方案详情加载失败时提供重试；重试仅重新请求当前方案详情。 -->
    <a-alert
      v-if="detailFailed"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.memberArea.planDetailLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="handleDetailRetry">{{
          t("projectManagement.create.retry")
        }}</a-button>
      </template>
    </a-alert>
    <!-- 审核员整体校验占位：无控件，仅承载「每层至少一人」的行内错误提示，
         整行展示在模块卡片上方；仅在选中方案且详情就绪时渲染。 -->
    <a-form-item
      v-if="qualityPlanId !== undefined && !detailLoading"
      name="qualityUserIds"
      class="tms-field-item tms-field-item--ghost"
    />
    <!-- 模块卡片流式布局：标注员始终展示，选中方案后按层级追加审核员模块；列数随模块数量自适应，一行最多 3 个。 -->
    <div class="tms-grid" :class="gridClass">
      <div class="tms-module">
        <div class="tms-title">
          {{ t("projectManagement.create.memberArea.annotator") }}
        </div>
        <!-- 标注员树外包校验项：行内错误提示显示在成员卡片下方。 -->
        <a-form-item name="annotatorUserIds" class="tms-field-item">
          <div class="tms-block">
            <div class="tms-block-title">
              {{ t("projectManagement.create.memberArea.memberList") }}
            </div>
            <a-spin v-if="memberLoading" class="tms-tree-state" />
            <a-empty
              v-else-if="!memberTreeData.length"
              class="tms-tree-state"
              :description="
                t('projectManagement.create.memberArea.memberEmpty')
              "
            />
            <a-tree
              v-else
              checkable
              default-expand-all
              :checked-keys="annotatorIds"
              :tree-data="memberTreeData"
              @update:checked-keys="handleAnnotatorCheck"
            />
          </div>
        </a-form-item>
      </div>
      <!-- 方案详情加载中：审核员区域展示占位，避免层级渲染完成前后布局跳变。 -->
      <div
        v-if="qualityPlanId !== undefined && detailLoading"
        class="tms-module"
      >
        <div class="tms-placeholder"><a-spin /></div>
      </div>
      <div
        v-for="level in reviewerLevels"
        :key="level.draftKey"
        class="tms-module"
      >
        <div class="tms-title">{{ level.title }}</div>
        <div class="tms-block">
          <div class="tms-block-title">
            {{ t("projectManagement.create.memberArea.memberList") }}
          </div>
          <a-spin v-if="memberLoading" class="tms-tree-state" />
          <a-empty
            v-else-if="!memberTreeData.length"
            class="tms-tree-state"
            :description="t('projectManagement.create.memberArea.memberEmpty')"
          />
          <a-tree
            v-else
            checkable
            default-expand-all
            :checked-keys="level.selectedIds"
            :tree-data="reviewerTreeData"
            @update:checked-keys="level.onCheck"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 团队成员模块：标注员与各审核层级卡片从左到右流式排列，一行最多 3 个、超出换行；
   列数随模块数量取 1～3（tms-grid--1/2/3），模块数少时卡片保持完整 400px 不被平分，
   等宽等距左对齐，行内剩余空间留在右侧。 */
.tms-grid {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(0, 400px);
  gap: 24px;
}

/* 2 个模块时占 2 列。 */
.tms-grid--2 {
  grid-template-columns: repeat(2, minmax(0, 400px));
}

/* 3 个及以上模块时占 3 列，宽屏一行最多 3 个。 */
.tms-grid--3 {
  grid-template-columns: repeat(3, minmax(0, 400px));
}

/* 单个成员模块：标题固定在卡片上方，卡片随内容自然伸展。 */
.tms-module {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* 模块标题：位于成员卡片上方，加粗展示角色或层级名称。 */
.tms-title {
  margin-bottom: 8px;
  color: var(--dm-text);
  font-weight: 600;
}

/* 成员选择卡片：白底浅色圆角边框，深浅主题随变量适配。 */
.tms-block {
  box-sizing: border-box;
  padding: 16px;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.tms-block-title {
  margin-bottom: 8px;
  color: var(--dm-text);
  font-weight: 600;
}

/* 未选方案提示与详情加载占位：与成员卡片一致的浅色边框视觉。 */
.tms-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 120px;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  color: var(--dm-text-3);
}

/* 行内校验项：树块外包的校验容器去掉默认下边距，错误提示紧贴成员块下方。 */
.tms-field-item {
  margin-bottom: 0;
}

/* 审核员整体校验占位：无控件，压缩默认最小高度避免未出错时留白。 */
.tms-field-item--ghost :deep(.ant-form-item-control-input) {
  min-height: 0;
}

/* 成员树的加载与空态在容器内居中占位。 */
.tms-tree-state {
  width: 100%;
  padding: 24px 0;
}

/* 中窄屏时模块卡片最多 2 列，仍保留 400px 最大宽度。 */
@media (width <= 1024px) {
  .tms-grid,
  .tms-grid--2,
  .tms-grid--3 {
    grid-template-columns: repeat(2, minmax(0, 400px));
  }
}

/* 窄屏时模块卡片退化为单列，仍保留 400px 最大宽度。 */
@media (width <= 640px) {
  .tms-grid,
  .tms-grid--2,
  .tms-grid--3 {
    grid-template-columns: minmax(0, 400px);
  }
}
</style>
