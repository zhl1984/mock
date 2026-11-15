<script setup lang="ts">
import { computed, inject, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message, type FormInstance } from "ant-design-vue";
import type { Rule } from "ant-design-vue/es/form";
import dayjs from "dayjs";
import {
  createMerchantApi,
  getMerchantDetailApi,
  updateMerchantApi,
  type MerchantForm,
} from "@/api/merchant";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { DATE_FORMAT } from "@/constants/date";
import { isValidMobilePhone } from "@/utils/verify";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setBreadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
const formRef = ref<FormInstance>();
const form = reactive(createMerchantForm());
const loading = ref(false);
const submitting = ref(false);
const ready = ref(false);
const error = ref("");
let loadVersion = 0;

/** 每次进入表单重新计算默认授权日期，避免复用旧草稿。 */
function createMerchantForm(): MerchantForm {
  return {
    merchantName: "",
    loginName: "",
    contact: "",
    contactWay: "",
    expireDate: dayjs().add(15, "day").format(DATE_FORMAT),
  };
}

/** 复用登录页的手机号规则，空值交给必填校验处理。 */
async function validateMobile(_rule: Rule, value: string): Promise<void> {
  if (value && !isValidMobilePhone(value))
    throw new Error(t("merchantManagement.validation.mobile"));
}

/** 同一表单按路由区分新增、查看和编辑，不依赖详情中的密码掩码。 */
const mode = computed(() =>
  route.name === "merchant-create"
    ? "create"
    : route.name === "merchant-edit"
      ? "edit"
      : "view",
);
const readOnly = computed(() => mode.value === "view");
const title = computed(() => t(`merchantManagement.modal.title.${mode.value}`));
const subtitle = computed(() =>
  t(`merchantManagement.modal.subtitle.${mode.value}`),
);
/** 字段校验随语言变化更新；唯一性以服务端返回的业务错误为准。 */
const rules = computed<Record<string, Rule[]>>(() => {
  const required = (field: string): Rule => ({
    required: true,
    whitespace: true,
    message: t(`merchantManagement.validation.${field}`),
  });
  const length: Rule = {
    max: 50,
    message: t("merchantManagement.validation.maxLength"),
  };
  return {
    merchantName: [required("merchantName"), length],
    loginName: [required("loginName"), length],
    contact: [required("contact"), length],
    contactWay: [
      required("contactWay"),
      {
        validator: validateMobile,
      },
    ],
    expireDate: [required("expireDate")],
  };
});

/** 读取详情后只复制业务字段；失败保持不可保存，旧请求不能覆盖新路由。 */
async function loadDetail(): Promise<void> {
  const version = ++loadVersion;
  ready.value = false;
  error.value = "";
  loading.value = true;
  formRef.value?.clearValidate();
  Object.assign(form, createMerchantForm());
  try {
    if (mode.value !== "create") {
      const id = Number(route.params.id);
      // 拒绝非法地址，避免请求到错误记录或把详情失败当成新建。
      if (!Number.isSafeInteger(id) || id <= 0)
        throw new Error(t("merchantManagement.feedback.detailFailed"));
      const detail = await getMerchantDetailApi(id);
      if (version !== loadVersion) return;
      Object.assign(form, {
        merchantName: detail.merchantName,
        loginName: detail.loginName,
        contact: detail.contact,
        contactWay: detail.contactWay,
        expireDate: detail.expireDate,
      });
    }
    ready.value = true;
  } catch (cause) {
    if (version === loadVersion)
      error.value =
        cause instanceof Error
          ? cause.message
          : t("merchantManagement.feedback.detailFailed");
  } finally {
    if (version === loadVersion) loading.value = false;
  }
}

/** 返回仍挂载的列表，分页和搜索由父页面继续维护。 */
function handleBack(): void {
  if (!submitting.value) void router.push({ name: "merchant-management" });
}

/** 校验期间也锁定提交；只在业务保存成功后返回列表。 */
async function handleSave(): Promise<void> {
  if (
    submitting.value ||
    loading.value ||
    !ready.value ||
    readOnly.value ||
    !formRef.value
  )
    return;
  submitting.value = true;
  try {
    try {
      await formRef.value.validate();
    } catch {
      // Ant Design 已展示字段错误，保留输入供修正。
      return;
    }
    const values = {
      ...form,
      merchantName: form.merchantName.trim(),
      loginName: form.loginName.trim(),
      contact: form.contact.trim(),
      contactWay: form.contactWay.trim(),
    };
    // 仅新增提供初始密码，编辑仍只提交资料，避免覆盖已有密码。
    if (mode.value === "create")
      await createMerchantApi({ ...values, loginPassword: "admin123456" });
    else await updateMerchantApi(Number(route.params.id), values);
    message.success(t("merchantManagement.feedback.saveSuccess"));
    await router.push({ name: "merchant-management" });
  } catch (cause) {
    message.error(
      cause instanceof Error
        ? cause.message
        : t("merchantManagement.feedback.saveFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

/** 模式或记录变化时重载并更新面包屑；组件卸载由 Vue 自动停止监听。 */
watch(
  () => route.fullPath,
  () => {
    setBreadcrumb?.(() => [
      {
        title: t("merchantManagement.table.title"),
        path: "/merchant-management",
      },
      { title: title.value, path: route.fullPath },
    ]);
    void loadDetail();
  },
  { immediate: true },
);
// 使离开页面后返回的详情失效，不更新已销毁页面的草稿。
onBeforeUnmount(() => {
  loadVersion += 1;
});
</script>

<template>
  <main class="merchant-detail-page secondary-form-page flex-column w-full">
    <div class="md-body secondary-form-body flex-column gap-24">
      <header class="flex-column gap-4">
        <h1 class="md-title font-lg m-0">{{ title }}</h1>
        <p class="md-subtitle font-sm m-0">{{ subtitle }}</p>
      </header>
      <a-spin :spinning="loading" class="md-content">
        <a-alert v-if="error" type="error" show-icon :message="error">
          <template #action
            ><a-button @click="loadDetail">{{
              t("merchantManagement.actions.retry")
            }}</a-button></template
          >
        </a-alert>
        <a-form
          v-else-if="ready"
          ref="formRef"
          :model="form"
          :rules="rules"
          layout="vertical"
          size="middle"
          autocomplete="off"
          :disabled="readOnly || submitting"
        >
          <a-form-item
            name="merchantName"
            :label="t('merchantManagement.fields.merchantName')"
            class="secondary-form-field"
          >
            <a-input
              v-model:value="form.merchantName"
              :maxlength="50"
              size="large"
            />
          </a-form-item>
          <a-form-item
            name="loginName"
            :label="t('merchantManagement.fields.loginName')"
            class="secondary-form-field"
          >
            <a-input
              v-model:value="form.loginName"
              :maxlength="50"
              :disabled="mode !== 'create' || submitting"
              autocomplete="off"
              size="large"
            />
          </a-form-item>
          <a-form-item
            name="contact"
            :label="t('merchantManagement.fields.contact')"
            class="secondary-form-field"
          >
            <a-input
              v-model:value="form.contact"
              :maxlength="50"
              size="large"
            />
          </a-form-item>
          <a-form-item
            name="contactWay"
            :label="t('merchantManagement.fields.contactWay')"
            class="secondary-form-field"
          >
            <a-input
              v-model:value="form.contactWay"
              :maxlength="11"
              inputmode="tel"
              size="large"
            />
          </a-form-item>
          <a-form-item
            name="expireDate"
            :label="t('merchantManagement.fields.expireDate')"
            class="secondary-form-field"
          >
            <a-date-picker
              v-model:value="form.expireDate"
              value-format="YYYY-MM-DD"
              format="YYYY-MM-DD"
              class="md-date"
              size="large"
            />
          </a-form-item>
        </a-form>
      </a-spin>
    </div>
    <footer v-if="!readOnly" class="md-footer secondary-form-footer flex gap-8">
      <a-button
        type="primary"
        size="large"
        :loading="submitting"
        :disabled="!ready || loading"
        @click="handleSave"
        >{{ t("merchantManagement.actions.confirm") }}</a-button
      >
      <a-button size="large" :disabled="submitting" @click="handleBack">{{
        t("common.cancel")
      }}</a-button>
    </footer>
  </main>
</template>

<style scoped>
.merchant-detail-page {
  height: 100%;
  min-height: 0;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.md-body {
  flex: 1;
  min-height: 0;
  padding-top: 24px;
  padding-bottom: 24px;
  overflow: hidden;
}
.md-content {
  flex: 1;
  overflow: auto;
}
.md-title {
  font-weight: 600;
}
.md-subtitle {
  color: var(--dm-text-3);
}
.md-date {
  width: 100%;
}
.md-footer {
  flex: 0 0 auto;
  padding-top: 16px;
  padding-bottom: 16px;
  border-top: 1px solid var(--dm-border);
}
</style>
