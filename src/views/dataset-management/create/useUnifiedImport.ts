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
import { getSearchScenes } from "@/api/semantic-search";
import {
  archiveValidation,
  getUnifiedImportState,
  isStorageSubdirectory,
  resolvePlatformFormat,
  platformTypeFamily,
  scanUnifiedImportDirectory,
  submitUnifiedDatasetImport,
  type ImportDataType,
  type ImportDesignState,
  type ImportScan,
} from "@/api/dataset-import-design";

/** 表单草稿由页面独占，类型/来源变化使旧扫描失效。 */
export function useUnifiedImport() {
  const { t } = useI18n();
  const router = useRouter();
  const datasets = useDatasetStore();
  const user = useUserStore();
  let completedImport:
    | { id: number; preview: boolean; identity: DatasetIdentity }
    | undefined;
  const tr = (key: string) => t(`datasetImport.${key}`);
  const formRef = ref<FormInstance>();
  const config = shallowRef<ImportDesignState>();
  const platformTypes = shallowRef<DatasetTypeOption[]>([]);
  const sceneOptions = shallowRef<{ value: number; label: string }[]>([]);
  const loading = ref(false);
  const loadFailed = ref(false);
  const submitting = ref(false);
  const scanning = ref(false);
  const progress = ref(0);
  const scan = shallowRef<ImportScan>();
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
  const vectorAvailable = computed(
    () => form.dataType === "image" || isVideo.value,
  );
  const file = computed(() => files.value[0]);
  const bucket = computed(
    () =>
      `${config.value?.storage.bucketPrefix ?? ""}${merchantId.value ?? "default"}`,
  );
  const root = computed(() => config.value?.storage.root ?? "");
  const storageAvailable = computed(
    () => config.value?.storage.available === true,
  );
  const scanCategories = computed(() => scan.value?.categories ?? []);
  const fileError = computed(() => {
    const selected = file.value;
    if (!selected) return undefined;
    const key = archiveValidation(
      { name: selected.name, size: selected.size ?? 0 },
      config.value?.maxArchiveBytes ?? 5_000_000_000,
    );
    return key ? tr(key) : undefined;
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
    directory: [
      {
        validator: async () => {
          if (!isStorageSubdirectory(form.directory))
            throw new Error(tr("invalidDirectory"));
        },
        trigger: "blur",
      },
    ],
  };
  /** 独立读取现有场景与生产格式，失败保留错误，不替换登录或已有接口。 */
  async function load(): Promise<void> {
    loading.value = true;
    loadFailed.value = false;
    try {
      const results = await Promise.allSettled([
        getUnifiedImportState(),
        getDatasetTypesApi(),
        getSearchScenes(),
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
      else message.error(t("semanticSearch.loadFailed"));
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
    const key = archiveValidation(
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
        }),
      },
    ];
    return false;
  }
  let scanRequest = 0;
  /** 目录扫描只接受当前格式和目录，变更期间返回的旧结果丢弃。 */
  async function handleScan(): Promise<void> {
    if (scanning.value || !form.format || !storageAvailable.value) return;
    try {
      await formRef.value?.validateFields(["directory", "dataType", "format"]);
    } catch {
      return;
    }
    const current = ++scanRequest;
    const directory = form.directory;
    const format = form.format;
    scanning.value = true;
    scan.value = undefined;
    try {
      const result = await scanUnifiedImportDirectory(directory, format);
      if (
        current === scanRequest &&
        form.source === "storage" &&
        directory === form.directory &&
        format === form.format
      )
        scan.value = result;
    } catch (error) {
      message.error(error instanceof Error ? error.message : tr("failed"));
    } finally {
      scanning.value = false;
    }
  }
  /** 校验当前来源后提交；真实接口异常保留表单，设计能力只在业务API局部模拟。 */
  async function handleSubmit(): Promise<void> {
    if (submitting.value || loading.value) return;
    const confirmedAt = new Date();
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }
    if (!form.dataType || !form.format) return;
    if (
      form.source === "browser" &&
      (!file.value?.originFileObj || fileError.value)
    ) {
      message.error(fileError.value || tr("fileRequired"));
      return;
    }
    if (form.source === "storage" && (!scan.value || !storageAvailable.value)) {
      message.warning(tr("scanFirst"));
      return;
    }
    submitting.value = true;
    progress.value = 0;
    try {
      // 已完成导入只重试元信息保存，避免失败重试再次上传原文件。
      if (!completedImport) {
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
            file: file.value?.originFileObj,
            scanId: scan.value?.id,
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
        completedImport = { ...result, identity };
      }
      try {
        await saveDatasetIdentity(completedImport.id, completedImport.identity);
      } catch {
        message.error(t("datasetManagement.copy.metadataFailed"));
        return;
      }
      const result = completedImport;
      if (result.preview) await datasets.refreshImportDesignRecords();
      else
        await datasets
          .refresh()
          .catch(() =>
            message.warning(t("semanticSearch.realDatasetUnavailable")),
          );
      completedImport = undefined;
      message.success(tr("imported"));
      void router.push({ name: "dataset-management" });
    } catch (error) {
      message.error(error instanceof Error ? error.message : tr("failed"));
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
  // 依赖变更只废弃校验和扫描结论，不提前提交用户草稿。
  watch(
    () => form.dataType,
    () => {
      form.format =
        formatOptions.value.length === 1
          ? formatOptions.value[0]?.value
          : undefined;
      form.autoVector = false;
      applyDefaultScene();
    },
  );
  watch(
    () => [form.format, form.directory, form.source],
    () => {
      scanRequest += 1;
      scan.value = undefined;
      formRef.value?.clearValidate();
    },
  );
  onMounted(load);
  return {
    t,
    tr,
    formRef,
    form,
    rules,
    loading,
    loadFailed,
    load,
    submitting,
    scanning,
    progress,
    files,
    file,
    fileError,
    typeOptions,
    formatOptions,
    sceneOptions,
    isVideo,
    vectorAvailable,
    bucket,
    root,
    merchantName,
    storageAvailable,
    scan,
    scanCategories,
    handleBeforeUpload,
    handleRemoveFile,
    handleScan,
    handleSubmit,
    handleBack,
  };
}
