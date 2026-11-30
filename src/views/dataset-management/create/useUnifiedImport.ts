import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { message, type FormInstance, type UploadFile } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import {
  createDatasetIdentity,
  assertDatasetIdentityAvailable,
  saveDatasetIdentity,
  type DatasetIdentity,
} from "@/api/dataset-catalog";
import { useUserStore } from "@/stores/user";
import { useDatasetStore } from "@/stores/dataset";
import { getDatasetTypesApi, type DatasetTypeOption } from "@/api/dataset";
import { getDisplayMerchant } from "@/api/merchant-switch";
import type { SearchImportStage } from "@/api/semantic-search";
import { getScenarioDesignListApi } from "@/api/scenario-design";
import {
  archiveValidation,
  searchImageArchiveValidation,
  getUnifiedImportState,
  resolvePlatformFormat,
  platformTypeFamily,
  submitUnifiedDatasetImport,
  supportsDatasetProcessing,
  type ImportDataType,
  type ImportDesignState,
} from "@/api/dataset-import-design";

import { useStorageFolders } from "./useStorageFolders";
import {
  saveDatasetPromptSettings,
  validateDatasetPromptSettings,
  type DatasetPromptSettings,
} from "@/api/prompt-templates";

/** 表单草稿由页面独占，类型/来源变化使旧扫描失效。 */
export function useUnifiedImport() {
  const { t } = useI18n();
  const router = useRouter();
  const datasets = useDatasetStore();
  const user = useUserStore();
  const completedImport = shallowRef<{
    id: number;
    preview: boolean;
    identity: DatasetIdentity;
  }>();
  const importComplete = computed(() => completedImport.value !== undefined);
  const tr = (key: string, params?: Record<string, unknown>) =>
    params ? t(`datasetImport.${key}`, params) : t(`datasetImport.${key}`);
  const formRef = ref<FormInstance>();
  const config = shallowRef<ImportDesignState>();
  const platformTypes = shallowRef<DatasetTypeOption[]>([]);
  const sceneOptions = shallowRef<{ value: number; label: string }[]>([]);
  const loading = ref(false);
  const loadFailed = ref(false);
  const submitting = ref(false);
  const progress = ref(0);
  const importStage = ref<SearchImportStage>();
  const importError = ref("");
  const importOutcomeUnknown = computed(
    () => importStage.value === "uncertain",
  );
  const importStatus = computed(
    () =>
      importError.value ||
      (importStage.value === "uploading"
        ? tr("stageUploading")
        : importStage.value === "importing"
          ? tr("stageImporting")
          : importStage.value === "confirmed"
            ? tr("stageConfirmed")
            : ""),
  );
  const importStatusType = computed<"info" | "warning" | "error">(() =>
    importOutcomeUnknown.value
      ? "warning"
      : importError.value
        ? "error"
        : "info",
  );
  const merchantId = ref<number | null>(null);
  const merchantName = ref("");
  const files = ref<UploadFile[]>([]);
  const form = reactive({
    name: "",
    description: "",
    dataType: undefined as ImportDataType | undefined,
    format: undefined as string | undefined,
    sceneIds: [] as number[],
    source: "browser" as "browser" | "storage",
    directory: "",
    autoVector: false,
    frameInterval: 1 as number | null,
  });
  const typeOptions = computed(() =>
    (config.value?.types ?? []).map((item) => ({
      value: item.value,
      label: tr(`types.${item.value}`),
    })),
  );
  // 保留已有独立图片标注格式，普通图片的自动识别/压缩包入口仍合并展示。
  const formatOptions = computed(() => {
    const options = (
      config.value?.types.find((item) => item.value === form.dataType)
        ?.formats ?? []
    ).map((value) => ({ value, label: tr(`formats.${value}`) }));
    if (form.dataType === "image") {
      for (const type of platformTypes.value.filter(
        (item) => platformTypeFamily(item) === "image",
      )) {
        for (const format of type.formats) {
          if (
            /pascal[ _-]*voc|(?:^|[ _-])voc(?:$|[ _-])|yolo/i.test(
              `${format.code} ${format.name}`,
            ) &&
            !options.some((item) => item.value === format.code)
          ) {
            options.push({ value: format.code, label: format.name });
          }
        }
      }
    }
    return options;
  });
  const isVideo = computed(() => form.dataType === "video");
  const processingAvailable = computed(() =>
    supportsDatasetProcessing(form.dataType),
  );
  const annotation = ref<DatasetPromptSettings>({ enabled: false });
  const storageDesignAvailable = computed(
    () =>
      processingAvailable.value &&
      Boolean(form.format && config.value?.scanSamples[form.format]),
  );
  const file = computed(() => files.value[0]);
  const realImageImport = computed(
    () => form.dataType === "image" && form.format === "images",
  );
  const bucket = computed(
    () =>
      `${config.value?.storage.bucketPrefix ?? ""}${merchantId.value ?? "default"}`,
  );
  const root = computed(() => config.value?.storage.root ?? "");
  // 文件地址完整只读展示；空相对目录代表该商户默认根路径。
  const storageAddressPrefix = computed(
    () => `s3://${bucket.value}/${root.value.replace(/^\/+|\/+$/g, "")}/`,
  );
  const storageAvailable = computed(
    () => config.value?.storage.available === true,
  );
  const storageFolders = useStorageFolders(
    () => ({
      merchantId: merchantId.value,
      address: storageAddressPrefix.value,
      source: form.source,
      format: form.format ?? "",
      dataType: form.dataType ?? "",
    }),
    () => {
      form.directory = "";
    },
  );
  const scanning = storageFolders.loading;
  const fileError = computed(() => {
    const selected = file.value;
    if (!selected) return undefined;
    const key = archiveValidation(
      { name: selected.name, size: selected.size ?? 0 },
      config.value?.maxArchiveBytes ?? 5_000_000_000,
    );
    const searchError = realImageImport.value
      ? searchImageArchiveValidation({
          name: selected.name,
          size: selected.size ?? 0,
        })
      : undefined;
    const errorKey = key ?? searchError;
    return errorKey ? tr(errorKey) : undefined;
  });
  const rules: Record<string, RuleObject[]> = {
    name: [
      {
        required: true,
        whitespace: true,
        max: 255,
        message: t("datasetManagement.create.validation.name"),
        trigger: "blur",
      },
    ],
    dataType: [
      { required: true, message: tr("typePlaceholder"), trigger: "change" },
    ],
    format: [
      { required: true, message: tr("formatPlaceholder"), trigger: "change" },
    ],
  };
  /** 独立读取现有场景与生产格式，失败保留错误，不替换登录或已有接口。 */
  async function load(): Promise<void> {
    loading.value = true;
    loadFailed.value = false;
    sceneOptions.value = [];
    try {
      const results = await Promise.allSettled([
        getUnifiedImportState(),
        getDatasetTypesApi(),
        getScenarioDesignListApi(),
        getDisplayMerchant(),
      ]);
      const [settings, platform, scenes, merchant] = results;
      if (settings.status === "rejected") throw settings.reason;
      config.value = settings.value;
      // 旧配置未给出间隔时，按最新需求带入1秒。
      form.frameInterval = settings.value.frameInterval ?? 1;
      if (
        platform.status === "fulfilled" &&
        String(platform.value.code) === "0"
      )
        platformTypes.value = platform.value.data ?? [];
      else message.warning(tr("typeLoadFailed"));
      if (scenes.status === "fulfilled")
        sceneOptions.value = scenes.value.map((item) => ({
          value: item.id,
          label: item.name,
        }));
      else throw new Error(t("scenarioConfig.feedback.listFailed"));
      if (merchant.status === "fulfilled" && merchant.value) {
        merchantId.value = merchant.value.id;
        merchantName.value = merchant.value.name;
      }
    } catch (error) {
      loadFailed.value = true;
      message.error(error instanceof Error ? error.message : tr("loadFailed"));
    } finally {
      loading.value = false;
    }
  }
  /** 上传选择仅保存受控文件；删除文件不会立即触发任何业务请求。 */
  function handleRemoveFile(): void {
    files.value = [];
  }
  /** 单个文件为上传边界，多文件拖入时整批拒绝，防止悄悄丢弃用户选择。 */
  function handleBeforeUpload(selected: File, batch: File[]): boolean {
    if (batch.length !== 1) {
      message.warning(tr("singleFile"));
      return false;
    }
    const key =
      (realImageImport.value
        ? searchImageArchiveValidation(selected)
        : undefined) ??
      archiveValidation(
        selected,
        config.value?.maxArchiveBytes ?? 5_000_000_000,
      );
    if (key) {
      message.error(tr(key));
      return false;
    }
    files.value = [
      {
        uid: `${selected.name}:${selected.lastModified}`,
        name: selected.name,
        size: selected.size,
        originFileObj: Object.assign(selected, {
          uid: `${selected.name}:${selected.lastModified}`,
          lastModifiedDate: new Date(selected.lastModified),
        }),
      },
    ];
    return false;
  }
  /** 选定类型与格式后读取后端授权的一级目录，不再调用样例格式扫描。 */
  async function handleScan(): Promise<void> {
    if (scanning.value || !storageAvailable.value) return;
    try {
      await formRef.value?.validateFields(["dataType", "format"]);
    } catch {
      return;
    }
    await storageFolders.scan();
  }
  /** 仅接收当前导入真实阶段回调，100%上传进度不能冒充向量已完成。 */
  function handleImportStage(stage: SearchImportStage): void {
    importStage.value = stage;
  }
  /** 校验当前来源后提交；真实接口异常保留表单，设计能力只在业务API局部模拟。 */
  async function handleSubmit(): Promise<void> {
    // 已上传但创建响应丢失时先核对列表，不能再次创建同一数据集。
    if (submitting.value || loading.value || importOutcomeUnknown.value) return;
    const confirmedAt = new Date();
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }
    if (submitting.value || !form.dataType || !form.format) return;
    if (
      !completedImport.value &&
      form.source === "browser" &&
      (!file.value?.originFileObj || fileError.value)
    ) {
      message.error(fileError.value || tr("fileRequired"));
      return;
    }
    // 有样例的目录可走设计导入，其余格式保留既有待接入状态。
    const storageDesign =
      form.source === "storage" && storageDesignAvailable.value;
    if (
      !completedImport.value &&
      form.source === "storage" &&
      (!storageDesign ||
        !storageFolders.folders.value.some(
          ({ path }) => path === form.directory,
        ))
    ) {
      message.warning(
        tr(form.directory ? "storageImportPending" : "selectFolder"),
      );
      return;
    }
    submitting.value = true;
    progress.value = 0;
    importError.value = "";
    try {
      if (processingAvailable.value)
        await validateDatasetPromptSettings(annotation.value);
      // 已完成导入只重试元信息保存，避免失败重试再次上传原文件。
      if (!completedImport.value) {
        const identity = createDatasetIdentity(
          user.user?.userName || user.user?.loginName || null,
          confirmedAt,
        );
        await assertDatasetIdentityAvailable(identity);
        const result = await submitUnifiedDatasetImport(
          {
            ...form,
            dataType: form.dataType,
            format: form.format,
            name: form.name.trim(),
            description: form.description.trim(),
            sceneIds: [...form.sceneIds],
            file:
              form.source === "browser" ? file.value?.originFileObj : undefined,
            scanId: storageDesign
              ? `${form.format}:${form.directory.trim()}`
              : undefined,
            onStage: handleImportStage,
            onProgress: (value) => {
              progress.value = value;
            },
          },
          resolvePlatformFormat(
            platformTypes.value,
            form.dataType,
            form.format,
          ),
        );
        // 自动驾驶原上传协议不接收向量策略，将其保存到本地数据集目录。
        completedImport.value = {
          ...result,
          identity:
            !result.preview && form.dataType === "autonomous"
              ? { ...identity, autoVector: form.autoVector }
              : identity,
        };
      }
      const result = completedImport.value;
      try {
        await saveDatasetIdentity(result.id, result.identity);
      } catch {
        message.error(t("datasetManagement.copy.metadataFailed"));
        return;
      }
      // 与导入结果分开保存，失败重试只更新元数据，不会重新传输文件。
      if (processingAvailable.value)
        await saveDatasetPromptSettings(result.id, annotation.value);
      if (result.preview) await datasets.refreshImportDesignRecords();
      else
        await datasets
          .refresh()
          .catch(() =>
            message.warning(t("semanticSearch.realDatasetUnavailable")),
          );
      completedImport.value = undefined;
      message.success(
        storageDesign
          ? tr("storageImportDesignSaved")
          : realImageImport.value && !result.preview
            ? tr(
                form.autoVector
                  ? "realImportAccepted"
                  : "realImportWithoutVectors",
                { id: result.id },
              )
            : tr("imported"),
      );
      void router.push({ name: "dataset-management" });
    } catch (error) {
      importError.value = error instanceof Error ? error.message : tr("failed");
      message.error(importError.value);
    } finally {
      submitting.value = false;
    }
  }
  /** 默认场景按实际集合唯一匹配，不写死ID；缺失或重名时留给用户选择。 */
  function applyDefaultScene(): void {
    const names: Record<ImportDataType, string> = {
      medical: "医学影像",
      autonomous: "自动驾驶",
      image: "其他",
      video: "具身智能",
    };
    const dataType = form.dataType;
    const matches = dataType
      ? sceneOptions.value.filter((scene) => scene.label === names[dataType])
      : [];
    form.sceneIds = matches.length === 1 ? [matches[0]!.value] : [];
  }
  /** 取消仅返回原列表，不创建或扩大导入范围。 */
  function handleBack(): void {
    void router.push({ name: "dataset-management" });
  }
  watch(
    () => form.dataType,
    () => {
      form.format =
        formatOptions.value.length === 1
          ? formatOptions.value[0]?.value
          : undefined;
      form.autoVector = false;
      annotation.value = { enabled: false };
      applyDefaultScene();
    },
  );
  onMounted(load);
  return {
    t,
    tr,
    formRef,
    form,
    annotation,
    processingAvailable,
    storageDesignAvailable,
    rules,
    loading,
    loadFailed,
    load,
    submitting,
    scanning,
    progress,
    importOutcomeUnknown,
    importComplete,
    importStatus,
    importStatusType,
    files,
    file,
    fileError,
    typeOptions,
    formatOptions,
    sceneOptions,
    realImageImport,
    isVideo,
    storageAddressPrefix,
    merchantName,
    storageAvailable,
    folders: storageFolders.folders,
    folderCursor: storageFolders.cursor,
    foldersLoaded: storageFolders.loaded,
    folderError: storageFolders.error,
    handleMoreFolders: storageFolders.more,
    handleBeforeUpload,
    handleRemoveFile,
    handleScan,
    handleSubmit,
    handleBack,
  };
}
