<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { drivingParams, type DrivingRun } from "./driving-run";

const props = defineProps<{ run: DrivingRun }>();
const emit = defineEmits<{ advance: []; reset: [] }>();
const { t } = useI18n();

/** Show counts and sample identifiers for the action that can be taken now. */
const metrics = computed(() => {
  const r = props.run;
  const batch = Number(drivingParams(r.graph, "DrivingHuman").batchSize);
  return {
    total: r.total,
    paired: r.paired,
    drafts: r.draftCount,
    passed: r.passed,
    checked: r.checked,
    tasks: r.draftCount === r.total ? Math.ceil(r.total / batch) : 0,
  };
});
const details = computed(() => {
  const r = props.run;
  if (r.failures.length)
    return {
      title: "failure",
      reason: r.stage === "pairBlocked" ? "pair" : "ai",
      ids: r.failures,
    };
  if (r.issues.length) return { title: "rework", reason: "qc", ids: r.issues };
  if (r.recheck.length) return { title: "recheck", ids: r.recheck };
  return undefined;
});
</script>

<template>
  <div class="driving-run-panel">
    <a-space wrap>
      <strong>{{ run.id }}</strong>
      <a-tag color="processing">{{
        t("opsDriving.stages." + run.stage)
      }}</a-tag>
    </a-space>
    <dl class="drp-summary">
      <template v-for="(value, key) in metrics" :key="key">
        <dt>{{ t("opsDriving.metrics." + key) }}</dt>
        <dd>{{ value }}</dd>
      </template>
    </dl>
    <details v-if="details" class="drp-samples" open>
      <summary>
        {{ t("opsDriving.metrics." + details.title) }}（{{
          details.ids.length
        }}）
      </summary>
      <p v-if="details.reason">
        {{ t("opsDriving.reasons." + details.reason) }}
      </p>
      <p>{{ details.ids.join("、") }}</p>
    </details>
    <template v-if="run.release">
      <h4 class="font-sm">{{ t("opsDriving.result") }}</h4>
      <dl class="drp-summary">
        <template v-for="(value, key) in run.release" :key="key">
          <dt>{{ t("opsDriving.release." + key) }}</dt>
          <dd>{{ value }}</dd>
        </template>
      </dl>
    </template>
    <a-space wrap>
      <a-button
        v-if="run.stage !== 'released'"
        type="primary"
        @click="emit('advance')"
      >
        {{ t("opsDriving.actions." + run.stage) }}
      </a-button>
      <a-button type="link" @click="emit('reset')">{{
        t("opsDriving.reset")
      }}</a-button>
    </a-space>
  </div>
</template>

<style scoped>
.drp-summary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 12px;
  margin: 12px 0;
}
.drp-summary dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.drp-samples p {
  overflow-wrap: anywhere;
  max-height: 140px;
  overflow: auto;
  margin: 4px 0;
}
</style>
