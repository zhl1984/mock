<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { FormInstance } from "ant-design-vue";
import { ApartmentOutlined } from "@ant-design/icons-vue";
import dayjs from "dayjs";
import { useI18n } from "vue-i18n";
import {
  createMerchantApi,
  getMerchantDetailApi,
  updateMerchantApi,
  type Merchant,
  type MerchantForm,
} from "@/api/merchant";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

/** 表单页模式：新增、编辑、查看共用同一页面组件。 */
type FormPageMode = "create" | "view" | "edit";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 由路由名称推导页面模式，三条路由共用本组件。 */
const mode = computed<FormPageMode>(() => {
  const name = String(route.name ?? "");
  if (name === "merchant-management-create") return "create";
  if (name === "merchant-management-edit") return "edit";
  return "view";
});

/** 编辑与查看按路由参数加载商户；非法主键直接进入失败态。 */
const merchantId = computed<number | null>(() => {
  if (mode.value === "create") return null;
  const parsed = Number(route.params.id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

const loading = ref(false);
const loadFailed = ref(false);
const submitting = ref(false);
const formRef = ref<FormInstance>();

/** 表单数据；按设计稿不采集密码，初始密码默认策略待后端确认。 */
const form = reactive<Omit<MerchantForm, "loginPassword">>({
  merchantName: "",
  expireDate: "",
  contact: "",
  contactWay: "",
  loginName: "",
});

/** 校验规则沿用既有生产规则，三种模式一致。 */
const rules = computed(() => ({
  merchantName: [
    {
      required: true,
      message: t("merchantManagement.validation.merchantName"),
    },
  ],
  expireDate: [
    { required: true, message: t("merchantManagement.validation.expireDate") },
  ],
  loginName: [
    { required: true, message: t("merchantManagement.validation.loginName") },
  ],
  contact: [
    { required: true, message: t("merchantManagement.validation.contact") },
  ],
  contactWay: [
    { required: true, message: t("merchantManagement.validation.contactWay") },
    {
      pattern: /^1\d{10}$/,
      message: t("merchantManagement.validation.mobile"),
    },
  ],
}));

/** 查看模式禁用全部字段；编辑模式登录账号创建后不可修改。 */
const fieldsDisabled = computed(() => mode.value === "view");
const accountDisabled = computed(() => mode.value !== "create");

/** 卡片头部复用增删改查通用图标体系：新增、编辑、查看对应三种模式。 */
const headerMode = computed(
  () => (mode.value === "create" ? "create" : mode.value === "edit" ? "update" : "read") as const,
);

/** 面包屑第二级与页头标题按模式取对应文案。 */
const pageTitleKey = computed(() => {
  if (mode.value === "create") return "navigation.pages.merchantCreate";
  if (mode.value === "edit") return "navigation.pages.merchantEdit";
  return "navigation.pages.merchantDetail";
});

/** 重置表单；新增模式默认授权截止日期为当天。 */
function formReset(): void {
  Object.assign(form, {
    merchantName: "",
    expireDate:
      mode.value === "create" ? dayjs().format("YYYY-MM-DD") : "",
    contact: "",
    contactWay: "",
    loginName: "",
  });
  formRef.value?.clearValidate();
}

/** 返回商户列表页。 */
function handleBack(): void {
  void router.push({ name: "merchant-management" });
}

/** 编辑与查看模式加载商户详情并回填表单。 */
async function load(): Promise<void> {
  if (mode.value === "create") return;
  if (merchantId.value === null) {
    loadFailed.value = true;
    return;
  }
  loading.value = true;
  loadFailed.value = false;
  try {
    const detail: Merchant = await getMerchantDetailApi(merchantId.value);
    Object.assign(form, {
      merchantName: detail.merchantName,
      expireDate: detail.expireDate,
      contact: detail.contact,
      contactWay: detail.contactWay,
      loginName: detail.loginName,
    });
  } catch (e) {
    loadFailed.value = true;
    message.error(
      e instanceof Error
        ? e.message
        : t("merchantManagement.feedback.detailFailed"),
    );
  } finally {
    loading.value = false;
  }
}

/** 提交新增或编辑；成功后返回列表页，列表页重新挂载会自动刷新数据。 */
async function handleSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    // 校验失败时由表单项展示字段级错误信息。
    return;
  }
  submitting.value = true;
  try {
    if (mode.value === "create") {
      await createMerchantApi({ ...form });
    } else if (mode.value === "edit" && merchantId.value !== null) {
      // 表单不采集密码，更新暂不携带 loginPassword，策略待后端确认。
      await updateMerchantApi(merchantId.value, { ...form });
    }
    message.success(t("merchantManagement.feedback.saveSuccess"));
    handleBack();
  } catch (e) {
    message.error(
      e instanceof Error
        ? e.message
        : t("merchantManagement.feedback.saveFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

/** 定制主布局面包屑：商户列表 > 当前页面标题。 */
function syncBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/merchant-management",
      title: t("navigation.menus.merchantManagement"),
    },
    { path: route.fullPath, title: t(pageTitleKey.value) },
  ]);
}

onMounted(() => {
  syncBreadcrumb();
  formReset();
  void load();
});

// 三条路由复用同一组件且布局 router-view 未加 key，路由变化时需重新同步。
watch(
  () => route.fullPath,
  () => {
    syncBreadcrumb();
    formReset();
    void load();
  },
);
</script>

<template>
  <main class="merchant-form-page">
    <a-result
      v-if="loadFailed"
      status="404"
      :title="t('merchantManagement.feedback.detailFailed')"
    >
      <template #extra>
        <a-button @click="handleBack">{{
          t("merchantManagement.formPage.close")
        }}</a-button>
      </template>
    </a-result>
    <template v-else>
      <div class="mfp-body">
        <a-card :bordered="false" class="mfp-card">
          <a-spin :spinning="loading" class="mfp-spin">
            <DmAppFormHeader :mode="headerMode">
              <template #icon>
                <ApartmentOutlined />
              </template>
              <template #title>{{
                t(`merchantManagement.modal.title.${mode}`)
              }}</template>
              <template #subtitle>{{
                t(`merchantManagement.modal.subtitle.${mode}`)
              }}</template>
            </DmAppFormHeader>
            <a-form
              ref="formRef"
              class="mfp-form"
              :model="form"
              :rules="rules"
              layout="vertical"
              autocomplete="off"
            >
              <a-form-item
                name="merchantName"
                :label="t('merchantManagement.fields.merchantName')"
                required
              >
                <a-input
                  v-model:value="form.merchantName"
                  :disabled="fieldsDisabled"
                  :placeholder="t('merchantManagement.validation.merchantName')"
                />
              </a-form-item>
              <a-form-item
                name="expireDate"
                :label="t('merchantManagement.fields.expireDate')"
                required
              >
                <a-date-picker
                  v-model:value="form.expireDate"
                  value-format="YYYY-MM-DD"
                  :disabled="fieldsDisabled"
                  :placeholder="t('merchantManagement.validation.expireDate')"
                  style="width: 100%"
                />
              </a-form-item>
              <a-form-item
                name="loginName"
                :label="t('merchantManagement.fields.loginName')"
                required
              >
                <a-input
                  v-model:value="form.loginName"
                  :disabled="accountDisabled"
                  autocomplete="new-password"
                  :placeholder="t('merchantManagement.validation.loginName')"
                />
              </a-form-item>
              <a-form-item
                name="contact"
                :label="t('merchantManagement.fields.contact')"
                required
              >
                <a-input
                  v-model:value="form.contact"
                  :disabled="fieldsDisabled"
                  :placeholder="t('merchantManagement.validation.contact')"
                />
              </a-form-item>
              <a-form-item
                name="contactWay"
                :label="t('merchantManagement.fields.contactWay')"
                required
              >
                <a-input
                  v-model:value="form.contactWay"
                  :disabled="fieldsDisabled"
                  :placeholder="t('merchantManagement.validation.contactWay')"
                />
              </a-form-item>
            </a-form>
          </a-spin>
        </a-card>
      </div>
      <div class="mfp-actions">
        <template v-if="mode !== 'view'">
          <a-button class="mfp-cancel-btn" :disabled="submitting" @click="handleBack">{{
            t("merchantManagement.formPage.cancel")
          }}</a-button>
          <a-button type="primary" :loading="submitting" @click="handleSubmit">{{
            mode === "create"
              ? t("merchantManagement.actions.create")
              : t("merchantManagement.formPage.save")
          }}</a-button>
        </template>
        <a-button v-else class="mfp-cancel-btn" @click="handleBack">{{
          t("merchantManagement.formPage.close")
        }}</a-button>
      </div>
    </template>
  </main>
</template>

<style scoped>
/* 页面纵向布局：上方卡片内部滚动，底部操作条固定展示。 */
.merchant-form-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  color: var(--dm-text);
}

/* 内容区占满剩余高度并作为唯一滚动容器，卡片至少撑满视口高度。 */
.mfp-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

.mfp-card {
  min-height: 100%;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.mfp-card :deep(.ant-card-body) {
  padding: 28px 32px 32px;
}

.mfp-card :deep(.app-form-header) {
  margin-bottom: 24px;
}

/* 表单区按设计稿宽度收窄，控件高度与间距按设计稿还原。 */
.mfp-form {
  width: min(720px, 100%);
}

.mfp-form :deep(.ant-form-item) {
  margin-bottom: 20px;
}

.mfp-form :deep(.ant-form-item-label) {
  padding-bottom: 5px;
}

.mfp-form :deep(.ant-form-item-label > label) {
  color: var(--dm-text-2);
  font-size: 0.13rem;
}

.mfp-form :deep(.ant-input),
.mfp-form :deep(.ant-input-affix-wrapper),
.mfp-form :deep(.ant-picker) {
  min-height: 38px;
}

.mfp-form :deep(.ant-input-affix-wrapper .ant-input) {
  min-height: auto;
}

/* 底部操作条固定在页面底部：上边框分隔、容器背景色、按钮左对齐。 */
.mfp-actions {
  display: flex;
  flex: 0 0 65px;
  align-items: center;
  gap: 8px;
  padding: 0 24px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}

.mfp-actions :deep(.ant-btn) {
  min-width: 76px;
  height: 38px;
}

.mfp-actions :deep(.ant-btn-primary) {
  min-width: 92px;
}
</style>
