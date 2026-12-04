<script setup lang="ts">
import { DeleteOutlined } from "@ant-design/icons-vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { WorkflowCustom, WorkflowPort } from "@/api/ops-workflows";
import { colors } from "./canvas-model";
import WorkflowNodeSelect from "./WorkflowNodeSelect.vue";

const props = defineProps<{ custom: WorkflowCustom }>();
const emit = defineEmits<{ update: [config: WorkflowCustom] }>();
const { t } = useI18n();
const groups = ["inputs", "outputs"] as const;
type Group = (typeof groups)[number];
const kinds = Object.keys(colors);
const categories = [
  "trigger",
  "data",
  "ai",
  "human",
  "quality",
  "control",
  "output",
];
const methods = ["pending", "file", "service", "model"];
const categoryOptions = computed(() =>
  categories.map((value) => ({
    value,
    label: t("opsCanvas.custom.categories." + value),
  })),
);
const methodOptions = computed(() =>
  methods.map((value) => ({
    value,
    label: t("opsCanvas.custom.methods." + value),
  })),
);
const kindOptions = computed(() =>
  kinds.map((value) => ({ value, label: t("opsDriving.ports." + value) })),
);

/** Keep each card edit immutable to preserve saved versions and copies. */
function field(key: keyof Omit<WorkflowCustom, Group>, value: string | Event) {
  emit("update", {
    ...props.custom,
    [key]:
      typeof value === "string"
        ? value
        : (value.target as HTMLInputElement).value,
  });
}

/** Adding or renaming a port never changes the ID used by existing wires. */
function portEdit(
  group: Group,
  id: string,
  key: "name" | "kind" | "required" | "multiple",
  event: Event | string,
) {
  const target =
    typeof event === "string" ? undefined : (event.target as HTMLInputElement);
  const value = target
    ? target.type === "checkbox"
      ? target.checked
      : target.value
    : event;
  portList(
    group,
    props.custom[group].map((port) =>
      port.id === id ? { ...port, [key]: value } : port,
    ),
  );
}

/** Apply a new port list without deleting links from the graph. */
function portList(group: Group, ports: WorkflowPort[]) {
  emit("update", { ...props.custom, [group]: ports });
}

/** Remove only the selected port; the canvas keeps its existing wire for review. */
function removePort(group: Group, id: string) {
  portList(
    group,
    props.custom[group].filter((port) => port.id !== id),
  );
}

/** Generate an identity distinct from any display name or existing copy. */
function add(group: Group) {
  portList(group, [
    ...props.custom[group],
    {
      id: crypto.randomUUID(),
      name: "",
      kind: "FILES",
      required: group === "inputs",
      multiple: false,
    },
  ]);
}
</script>

<template>
  <details class="custom-processing-fields" open>
    <summary>{{ t("opsCanvas.custom.config") }}</summary>
    <label
      >{{ t("opsCanvas.custom.name")
      }}<input :value="custom.name" @change="field('name', $event)"
    /></label>
    <div class="cpf-field">
      <span>{{ t("opsCanvas.custom.category") }}</span>
      <WorkflowNodeSelect
        :label="t('opsCanvas.custom.category')"
        :value="custom.category"
        :options="categoryOptions"
        @change="field('category', $event)"
      />
    </div>
    <div class="cpf-field">
      <span>{{ t("opsCanvas.custom.method") }}</span>
      <WorkflowNodeSelect
        :label="t('opsCanvas.custom.method')"
        :value="custom.method"
        :options="methodOptions"
        @change="field('method', $event)"
      />
    </div>
    <label v-if="custom.method !== 'pending'"
      >{{ t("opsCanvas.custom.target")
      }}<input :value="custom.target" @change="field('target', $event)"
    /></label>
    <label
      >{{ t("opsCanvas.custom.parameters")
      }}<textarea
        :value="custom.parameters"
        rows="2"
        @change="field('parameters', $event)"
      />
    </label>
    <label
      >{{ t("opsCanvas.custom.mapping")
      }}<textarea
        :value="custom.mapping"
        rows="2"
        @change="field('mapping', $event)"
      />
    </label>
    <fieldset v-for="group in groups" :key="group">
      <legend>{{ t("opsCanvas.custom." + group) }}</legend>
      <div v-for="port in custom[group]" :key="port.id" class="cpf-port">
        <div class="cpf-port-header">
          <input
            :aria-label="t('opsCanvas.custom.portName')"
            :placeholder="t('opsCanvas.custom.portName')"
            :value="port.name"
            @change="portEdit(group, port.id, 'name', $event)"
          />
          <button
            type="button"
            class="cpf-port-delete"
            :title="t('opsCanvas.custom.removePort')"
            :aria-label="t('opsCanvas.custom.removePort')"
            @click="removePort(group, port.id)"
          >
            <DeleteOutlined aria-hidden="true" />
          </button>
        </div>
        <WorkflowNodeSelect
          :label="t('opsCanvas.custom.kind')"
          :value="port.kind"
          :options="kindOptions"
          @change="portEdit(group, port.id, 'kind', $event)"
        />
        <div class="cpf-port-options">
          <label v-if="group === 'inputs'" class="cpf-check"
            ><input
              type="checkbox"
              :checked="port.required"
              @change="portEdit(group, port.id, 'required', $event)"
            />{{ t("opsCanvas.custom.required") }}</label
          >
          <label class="cpf-check"
            ><input
              type="checkbox"
              :checked="port.multiple"
              @change="portEdit(group, port.id, 'multiple', $event)"
            />{{ t("opsCanvas.custom.multiple") }}</label
          >
        </div>
      </div>
      <button type="button" @click="add(group)">
        {{ t("opsCanvas.custom.addPort") }}
      </button>
    </fieldset>
  </details>
</template>

<style scoped>
.custom-processing-fields {
  margin: 4px 9px;
  max-height: 360px;
  overflow: auto;
}
.custom-processing-fields summary {
  cursor: pointer;
}
.custom-processing-fields label,
.cpf-field,
.cpf-port {
  display: grid;
  gap: 3px;
  margin-bottom: 6px;
}
.custom-processing-fields .cpf-check {
  display: flex;
  align-items: center;
  margin-bottom: 0;
}
.custom-processing-fields fieldset {
  min-width: 0;
  border: 0;
  margin: 0 0 8px;
  padding: 0;
}
.custom-processing-fields legend {
  margin-bottom: 4px;
  padding: 0;
}
.cpf-port {
  gap: 6px;
  padding: 8px;
  border: 1px solid #525255;
  border-radius: 6px;
  background: #252527;
}
.cpf-port-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
}
.cpf-port-options {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}
.cpf-port-delete {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  color: inherit;
  background: transparent;
  cursor: pointer;
}
.cpf-port-delete:hover,
.cpf-port-delete:focus-visible {
  background: #49494c;
  color: #ef7474;
}
.custom-processing-fields input,
.custom-processing-fields textarea,
.custom-processing-fields button {
  min-width: 0;
  font: inherit;
}
</style>
