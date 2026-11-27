import { onUnmounted, reactive, ref, shallowRef } from "vue";
import { message } from "ant-design-vue";
import {
  getLabelTemplateListApi,
  type LabelTemplateRecord,
} from "@/api/label-template";
import type { DmTableQuery } from "@/components/Table/types";
import { i18n } from "@/locales";
import utils from "@/utils";

/** 输入停顿后再查，避免每个字符都打列表接口。 */
const SEARCH_DEBOUNCE_MS = 400;

/** 管理列表服务查询，保护快速筛选和翻页时的响应顺序。 */
export function useTemplateList() {
  const keyword = ref("");
  const submittedKeyword = ref("");
  const categoryIds = ref<string[]>([]);
  const modelMatched = ref<boolean>();
  const rows = shallowRef<LabelTemplateRecord[]>([]);
  const loading = ref(false);
  const errorMessage = ref("");
  const pagination = reactive({ current: 1, pageSize: 10, total: 0 });
  let requestId = 0;

  /** 只接纳最新请求；删除末页最后一项时自动回到有效页码。 */
  async function loadList() {
    const currentRequest = ++requestId;
    loading.value = true;
    errorMessage.value = "";
    try {
      const result = await getLabelTemplateListApi({
        keyword: submittedKeyword.value,
        categoryIds: categoryIds.value,
        modelMatched: modelMatched.value,
        pageNo: pagination.current,
        pageSize: pagination.pageSize,
      });
      if (currentRequest !== requestId) return;
      const lastPage = Math.max(
        1,
        Math.ceil(result.total / pagination.pageSize),
      );
      // 当前筛选结果可能被删除，空末页需重新请求而非展示上一页旧数据。
      if (pagination.current > lastPage) {
        pagination.current = lastPage;
        await loadList();
        return;
      }
      rows.value = result.list;
      pagination.total = result.total;
    } catch (error) {
      if (currentRequest !== requestId) return;
      rows.value = [];
      pagination.total = 0;
      errorMessage.value =
        error instanceof Error
          ? error.message
          : i18n.global.t("labelTemplate.feedback.loadFailed");
      message.error(errorMessage.value);
    } finally {
      if (currentRequest === requestId) loading.value = false;
    }
  }
  /** 提交当前关键词；与上次相同则不重置页码、不发请求。 */
  function handleSearch() {
    const nextKeyword = keyword.value.trim();
    if (nextKeyword === submittedKeyword.value) return;
    submittedKeyword.value = nextKeyword;
    pagination.current = 1;
    void loadList();
  }
  /** 输入或清空后等待停顿再搜索，连续输入只提交最后一次。 */
  const handleKeywordInput = utils.debounce(() => {
    handleSearch();
  }, SEARCH_DEBOUNCE_MS);
  /** 筛选及页大小变化均回到第一页，页大小变化本身必须触发加载。 */
  function handleTableFilter(payload: DmTableQuery) {
    const category = Array.isArray(payload.filters.categoryId)
      ? payload.filters.categoryId[0]
      : undefined;
    // dmFilter 多选的首项为 ID 数组；排序去重后比较，避免勾选顺序触发重复请求。
    const nextCategories = Array.isArray(category)
      ? [
          ...new Set(
            category.filter((id): id is string => typeof id === "string"),
          ),
        ].sort()
      : [];
    const matched = Array.isArray(payload.filters.modelMatched)
      ? payload.filters.modelMatched[0]
      : undefined;
    const includesTrue = Array.isArray(matched) && matched.includes("true");
    const includesFalse = Array.isArray(matched) && matched.includes("false");
    // 全选和清空都不限制匹配状态，仅单独勾选时传对应布尔值。
    const nextMatched =
      includesTrue === includesFalse ? undefined : includesTrue;
    const resetPage =
      nextCategories.length !== categoryIds.value.length ||
      nextCategories.some((id, index) => id !== categoryIds.value[index]) ||
      nextMatched !== modelMatched.value ||
      payload.pagination.pageSize !== pagination.pageSize;
    const nextPage = resetPage ? 1 : payload.pagination.current;
    const changed = resetPage || nextPage !== pagination.current;
    categoryIds.value = nextCategories;
    modelMatched.value = nextMatched;
    pagination.current = nextPage;
    pagination.pageSize = payload.pagination.pageSize;
    if (changed) void loadList();
  }
  /** 离开列表时取消尚未触发的搜索，并使未完成请求失效。 */
  onUnmounted(() => {
    handleKeywordInput.cancel();
    requestId += 1;
  });
  return {
    keyword,
    rows,
    loading,
    errorMessage,
    pagination,
    loadList,
    handleSearch,
    handleKeywordInput,
    handleTableFilter,
  };
}
