<script setup lang="ts">
import { reactive, ref, watchEffect } from "vue";
import { UploadOutlined } from "@ant-design/icons-vue";
import { message, type UploadProps } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import { getPublicImageUrl } from "@/utils/common";

const { t } = useI18n();
const confirmed = {
  logo: null as File | null,
  platformName: t("login.platformName"),
  subtitle: t("login.subtitle"),
  copyright: t("login.copyright"),
};
const draft = reactive({ ...confirmed });
const logoError = ref(false);
const previewUrl = ref("");
const defaultLogoUrl = getPublicImageUrl("logo/Logo512.png");

// Release each local preview when the file changes or the page closes.
watchEffect((onCleanup) => {
  if (!draft.logo) {
    previewUrl.value = defaultLogoUrl;
    return;
  }
  const url = URL.createObjectURL(draft.logo);
  previewUrl.value = url;
  onCleanup(() => URL.revokeObjectURL(url));
});

/** Accept one image for local preview without triggering a network upload. */
const handleSelectLogo: NonNullable<UploadProps["beforeUpload"]> = (file) => {
  const supportedExtension = /\.(png|jpe?g)$/i.test(file.name);
  const supportedType =
    !file.type || ["image/png", "image/jpeg"].includes(file.type);
  logoError.value = !supportedExtension || !supportedType;
  if (!logoError.value) draft.logo = file;
  return false;
};

/** Report files the upload control rejects before its selection callback. */
function handleRejectedLogo() {
  logoError.value = true;
}

/** Confirm the current draft for this visit to the configuration page. */
function handleConfirm() {
  Object.assign(confirmed, draft);
  logoError.value = false;
  message.success(t("systemSettings.saved"));
}

/** Restore the last confirmed configuration, or the initial login defaults. */
function handleCancel() {
  Object.assign(draft, confirmed);
  logoError.value = false;
}
</script>

<template>
  <DmAppFormPageShell>
    <a-form
      id="system-settings-form"
      class="app-form-page-form"
      layout="vertical"
      :model="draft"
      @finish="handleConfirm"
    >
      <a-form-item
        name="platformName"
        :label="t('systemSettings.platformName')"
      >
        <a-input v-model:value="draft.platformName" />
      </a-form-item>
      <a-form-item name="subtitle" :label="t('systemSettings.subtitle')">
        <a-input v-model:value="draft.subtitle" />
      </a-form-item>
      <a-form-item name="copyright" :label="t('systemSettings.copyright')">
        <a-input v-model:value="draft.copyright" />
      </a-form-item>
      <a-form-item
        :label="t('systemSettings.logo')"
        :validate-status="logoError ? 'error' : undefined"
        :help="logoError ? t('systemSettings.invalidLogo') : undefined"
      >
        <a-upload-dragger
          accept=".png,.jpg,.jpeg,image/png,image/jpeg"
          :aria-label="t('systemSettings.logo')"
          :before-upload="handleSelectLogo"
          :show-upload-list="false"
          @reject="handleRejectedLogo"
        >
          <div class="system-settings-logo">
            <img :src="previewUrl" alt="" />
            <span
              ><UploadOutlined /> {{ t("systemSettings.replaceLogo") }}</span
            >
            <span v-if="draft.logo" class="system-settings-logo-name">{{
              draft.logo.name
            }}</span>
          </div>
        </a-upload-dragger>
        <div class="system-settings-logo-hint font-xs">
          <div>{{ t("systemSettings.logoFormats") }}</div>
          <div>{{ t("systemSettings.logoSize") }}</div>
        </div>
      </a-form-item>
    </a-form>
    <template #actions>
      <a-button type="primary" html-type="submit" form="system-settings-form">
        {{ t("systemSettings.confirm") }}
      </a-button>
      <a-button @click="handleCancel">{{ t("common.cancel") }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>

<style scoped>
.system-settings-logo {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 4px 12px;
  color: var(--dm-text-2);
}

.system-settings-logo img {
  width: 48px;
  height: 48px;
  object-fit: contain;
}

.system-settings-logo-name {
  max-width: 100%;
  overflow-wrap: anywhere;
}

.system-settings-logo-hint {
  margin-top: 8px;
  color: var(--dm-text-3);
}
</style>
