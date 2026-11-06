<script setup lang="ts">
import { computed, reactive } from "vue";
import type { TrackingSDK } from "./sdk";
import { text } from "./content";
import { parseProperties } from "./validation";
import { useFeedback } from "./useFeedback";
import SourceCode from "./SourceCode.vue";

const props = defineProps<{ sdk: TrackingSDK }>();
const form = reactive({
  type: "function",
  key: "demo.button.click",
  properties: '{"source":"toolbar"}',
  page: location.href,
});
const { result, failed, run } = useFeedback();
const code = computed(
  () =>
    `import { Tracking } from "/sdk/tracking.es.js";\n\nconst tracking = new Tracking();\ntracking.record(\n  ${JSON.stringify(form.type)},\n  ${JSON.stringify(form.key)},\n  ${form.properties},\n  ${JSON.stringify(form.page)},\n);`,
);

/** 事件属性通过 JSON 校验后再调用真实 SDK；回执只表示本地调用。 */
function handleRecord() {
  run(() => {
    if (!form.key.trim()) throw new Error(text.requiredKey);
    const properties = parseProperties(form.properties);
    new props.sdk.Tracking().record(form.type, form.key, properties, form.page);
    return text.recordResult;
  });
}
</script>

<template>
  <section class="tracking-record">
    <p class="td-description">{{ text.recordDescription }}</p>
    <a-form layout="vertical" size="middle" @finish="handleRecord">
      <div class="td-fields">
        <a-form-item :label="text.eventType"
          ><a-input v-model:value="form.type"
        /></a-form-item>
        <a-form-item :label="text.eventKey"
          ><a-input v-model:value="form.key"
        /></a-form-item>
      </div>
      <a-form-item :label="text.properties"
        ><a-textarea
          v-model:value="form.properties"
          :auto-size="{ minRows: 1, maxRows: 3 }"
      /></a-form-item>
      <a-form-item :label="text.pagePath"
        ><a-input v-model:value="form.page"
      /></a-form-item>
      <a-button type="primary" html-type="submit">{{
        text.recordAction
      }}</a-button>
    </a-form>
    <div
      class="td-result"
      :class="{ 'td-result--error': failed }"
      role="status"
    >
      {{ result }}
    </div>
    <SourceCode :code="code" />
  </section>
</template>
