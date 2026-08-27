<script setup lang="ts">
import { computed } from "vue";
import type { ScenarioLabel } from "@/api/scenario";
import { useLabelStore, type LabelTreeStoreNode } from "@/stores/label";

const props = defineProps<{
  labels: ScenarioLabel[];
  readonly: boolean;
}>();
const emit = defineEmits<{
  (event: "update:labels", value: ScenarioLabel[]): void;
}>();
const labelStore = useLabelStore();
const checkedKeys = computed(() => props.labels.map((item) => item.id));

/** 递归收集标签树中的实际标签节点。 */
function collectLabels(
  nodes: readonly LabelTreeStoreNode[],
): LabelTreeStoreNode[] {
  return nodes.flatMap((node) =>
    node.nodeType === "LABEL" ? [node] : collectLabels(node.children ?? []),
  );
}

/** 将树勾选结果转换为场景标签关联，新标签默认使用手动类型。 */
function handleCheck(keys: Array<string | number>): void {
  const current = new Map(props.labels.map((item) => [item.id, item]));
  const selected = collectLabels(labelStore.tree).filter((node) =>
    keys.includes(node.id),
  );
  emit(
    "update:labels",
    selected.flatMap((node) =>
      typeof node.id === "number"
        ? [
            {
              id: node.id,
              name: node.nodeName,
              labelType: current.get(node.id)?.labelType ?? "manual",
            },
          ]
        : [],
    ),
  );
}

/** 在手动与预标注两种状态之间切换单个标签。 */
// function handleToggleType(id: number): void {
//   if (props.readonly) return;
//   emit(
//     "update:labels",
//     props.labels.map((item) =>
//       item.id === id
//         ? {
//             ...item,
//             labelType:
//               item.labelType === "manual" ? "pre-annotation" : "manual",
//           }
//         : item,
//     ),
//   );
// }
</script>

<template>
  <div class="scenario-label-selector">
    <h3 class="sls-title">{{ $t("scenarioConfig.modal.labels.title") }}</h3>
    <div class="sls-grid">
      <a-card
        class="sls-panel"
        size="small"
        :title="$t('scenarioConfig.modal.labels.treeTitle')"
      >
        <template #extra>
          <a-tag color="blue">
            {{
              $t("scenarioConfig.modal.labels.selectedCount", {
                count: labels.length,
              })
            }}
          </a-tag>
        </template>
        <a-spin :spinning="labelStore.status === 'loading'">
          <a-tree
            class="sls-tree"
            :tree-data="labelStore.tree"
            :checked-keys="checkedKeys"
            checkable
            block-node
            :selectable="false"
            :disabled="readonly"
            :field-names="{
              title: 'nodeName',
              key: 'id',
              children: 'children',
            }"
            @check="handleCheck($event as Array<string | number>)"
          />
        </a-spin>
      </a-card>
      <a-card
        class="sls-panel"
        size="small"
        :title="$t('scenarioConfig.modal.labels.selectedTitle')"
      >
        <template #extra>
          <a-tag color="blue">
            {{
              $t("scenarioConfig.modal.labels.count", { count: labels.length })
            }}
          </a-tag>
        </template>
        <a-empty
          v-if="labels.length === 0"
          :description="$t('scenarioConfig.modal.labels.empty')"
        />
        <div v-else class="sls-cards">
          <div
            v-for="label in labels"
            :key="label.id"
            class="sls-card flex-between gap-8"
          >
            <strong>{{ label.name }}</strong>
            <a-tag
              class="sls-type-tag"
              :color="
                label.labelType === 'pre-annotation' ? 'success' : 'default'
              "
              :role="readonly ? undefined : 'button'"
              :tabindex="readonly ? undefined : 0"
            >
              {{ $t(`scenarioConfig.modal.labelType.${label.labelType}`) }}
            </a-tag>
          </div>
        </div>
      </a-card>
    </div>
  </div>
</template>

<style scoped lang="less">
.sls-title {
  margin: 0 0 16px;
  color: var(--dm-text);
}
.sls-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  height: 300px;
}
.sls-panel {
  height: 100%;
  overflow: hidden;

  :deep(.sls-tree) {
    .ant-tree-treenode {
      height: 36px;
      align-items: center;
      .ant-tree-switcher {
        line-height: 32px;
      }
      .ant-tree-checkbox {
        margin-top: 0;
      }

      &.ant-tree-treenode-checkbox-checked .ant-tree-node-content-wrapper {
        padding: 4px 8px;
        font-weight: bold;
        color: var(--dm-primary);
        background-color: var(--dm-primary-bg);
      }
    }
  }
}
.sls-panel :deep(.ant-card-body) {
  height: calc(100% - 39px);
  overflow-y: auto;
}
.sls-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.sls-card {
  padding: 8px 10px;
  border: 1px solid var(--dm-border-2);
  background-color: var(--dm-bg-layout);
  border-radius: 8px;
}
.sls-card strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sls-type-tag {
  flex: none;
  margin: 0;
  user-select: none;
  width: 54px;
  text-align: center;
  font-weight: bold;
  cursor: not-allowed;
  color: var(--dm-text-disabled);
  background: var(--dm-bg-disabled);
  border-color: var(--dm-border-disabled);
}
@media (width <= 48rem) {
  .sls-grid {
    grid-template-columns: 1fr;
    height: 640px;
  }
  .sls-cards {
    grid-template-columns: 1fr;
  }
}
</style>
