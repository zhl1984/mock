<script setup lang="ts">
import { computed, ref, watch } from "vue";
import catalog from "./panelCatalog.json";
const props = withDefaults(
  defineProps<{ modelValue?: string; compact?: boolean }>(),
  {
    modelValue: "demo/label-panel",
    compact: false,
  },
);
const emit = defineEmits<{ "update:modelValue": [id: string] }>();
const scenario = ref(props.modelValue.split("/")[0] || "demo");
const selected = ref(props.modelValue);
const scenarioOptions = [
  { label: "演示平台", value: "demo" },
  { label: "2D 平台", value: "2d" },
  { label: "道路平台", value: "road" },
  { label: "医疗平台", value: "health" },
  { label: "具身智能平台", value: "embodied" },
];
const options = computed(() =>
  catalog
    .filter((p) => p.scenario === scenario.value)
    .map((p) => ({ label: `${p.layout} · ${p.role}`, value: p.id })),
);
const panel = computed(
  () => catalog.find((p) => p.id === selected.value) || catalog[0]!,
);
const baseMessages = [
  {
    type: "SCENARIO_CONTEXT",
    payload: "{ theme, locale }",
    use: "由 PlatformMessageClient.onContextChange 更新上下文",
  },
  {
    type: "COLLECT_DATA",
    payload: "{ purpose } + receiptId + handshakeId",
    use: "管理器握手并调用已登记的收集器",
  },
  {
    type: "RECEIPT_HANDSHAKE / RECEIPT_RESULT",
    payload: "accepted / { status, message, data }",
    use: "SDK 内部处理，不交给普通业务回调",
  },
];
/** 切类型后选择第一项，避免把上一种平台的面板 ID 带入新实例。 */
function handleScenario(value: string) {
  scenario.value = value;
  handlePanel(catalog.find((p) => p.scenario === value)!.id);
}
/** 选择只改变文档与演练配置；运行中的实例由调用方安全重建。 */
function handlePanel(value: string) {
  selected.value = value;
  emit("update:modelValue", value);
}
watch(
  () => props.modelValue,
  (value) => {
    selected.value = value;
    scenario.value = value.split("/")[0]!;
  },
);
</script>
<template>
  <section class="panel-catalog">
    <a-space wrap
      ><a-select
        :value="scenario"
        :options="scenarioOptions"
        class="pc-select"
        aria-label="平台类型"
        @change="handleScenario" /><a-select
        :value="selected"
        :options="options"
        class="pc-select"
        aria-label="已支持面板"
        @change="handlePanel"
    /></a-space>
    <details :open="!compact" class="pc-details">
      <summary>当前平台全部通信契约</summary>
      <p>
        <a-tag color="blue">{{ panel.role }}</a-tag
        ><code>{{ panel.scenario }}/{{ panel.layout }}</code>
      </p>
      <p class="pc-note">
        原业务注册：{{ panel.source }}。以下为正式布局契约；本站使用隔离协议演练
        UI，业务初始化、渲染和 API 由原布局负责。
      </p>
      <h3>接收的业务消息</h3>
      <a-empty
        v-if="!panel.incoming.length"
        description="没有额外业务入站处理；通用协议见下表"
      />
      <div
        v-for="entry in panel.incoming"
        :key="entry.type"
        class="pc-contract"
      >
        <strong>{{ entry.type }}</strong>
        <p>监听：layout 的 registerMessageHandler；以下为源码筛选条件。</p>
        <pre>{{ entry.handler }}</pre>
        <p>{{ entry.payload }}</p>
      </div>
      <h3>发送的业务消息与载荷</h3>
      <a-empty
        v-if="!panel.outgoing.length"
        description="未配置额外布局事件映射"
      />
      <div
        v-for="entry in panel.outgoing"
        :key="entry.type"
        class="pc-contract"
      >
        <strong>{{ entry.type }}</strong>
        <p>
          source（发送方）：<code>{{ panel.role }}</code>
        </p>
        <p>
          target（接收方）：<code>{{ entry.target }}</code>
        </p>
        <p>
          布局事件：<code>emit("{{ entry.event }}")</code>
        </p>
        <p>payload：</p>
        <pre>{{ entry.payload }}</pre>
      </div>
      <h3>数据收集</h3>
      <p>
        {{
          panel.purposes.length
            ? panel.purposes.join("、")
            : "没有登记业务收集用途，不能假定该面板参与保存。"
        }}
      </p>
      <p class="pc-note">
        是否参与仍受模式和业务状态限制。演练输入不是正式后端数据，不执行保存。
      </p>
      <h3>通用协议</h3>
      <div v-for="entry in baseMessages" :key="entry.type" class="pc-contract">
        <strong>{{ entry.type }}</strong>
        <pre>{{ entry.payload }}</pre>
        <p>{{ entry.use }}</p>
      </div>
      <p class="pc-note">
        载荷片段保留源码变量名，表示实际 emit
        表达式。字段含义和业务值须结合当前布局初始化数据；不是服务端结果。
      </p>
    </details>
  </section>
</template>
<style scoped>
.panel-catalog {
  min-width: 0;
}
.pc-select {
  min-width: 210px;
}
.pc-details {
  margin-top: 12px;
}
.pc-details summary {
  cursor: pointer;
  font-weight: 600;
}
.pc-note {
  color: var(--vp-c-text-2);
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}
.pc-contract {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  padding: 12px;
  margin: 12px 0;
}
.pc-contract p {
  font-size: 0.8125rem;
}
.pc-contract pre {
  background: var(--vp-code-block-bg);
  padding: 12px;
  overflow: auto;
  max-height: 200px;
  font-size: 0.75rem;
}
</style>
