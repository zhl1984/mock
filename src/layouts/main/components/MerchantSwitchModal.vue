<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  getSwitchableAccountsApi,
  switchAccountApi,
  type HeaderMerchant,
} from "@/api/header-merchant";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { reloadMerchantSession } from "@/layouts/main/merchant-session";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ "update:open": [open: boolean] }>();
const { t } = useI18n();
const query = ref("");
// 输入草稿与已提交关键词分开，编辑搜索框后翻页仍沿用上次有效查询。
const keyword = ref("");
const pageNo = ref(1);
const pageSize = ref(10);
const total = ref(0);
const loading = ref(false);
const loadFailed = ref(false);
// 用目标 ID 同时标识 loading 行和全局切换锁，成功后保持锁直至页面重载。
const switchingUserId = ref<number | null>(null);
// 固定当前账号独立于列表保存，搜索无结果时顶部信息仍可展示。
const currentAccount = shallowRef<HeaderMerchant | null>(null);
const accounts = shallowRef<HeaderMerchant[]>([]);
// 请求序号隔离分页、搜索及弹窗生命周期，避免慢响应覆盖后续查询。
let requestId = 0;
const isSwitching = computed(() => switchingUserId.value !== null);
// 行状态在脚本统一派生，模板只消费结果，不参与账号身份判断。
const rows = computed(() =>
  accounts.value.map((account) => ({
    ...account,
    isCurrent: account.userId === currentAccount.value?.userId,
    isPending: account.userId === switchingUserId.value,
    disabled:
      loading.value ||
      isSwitching.value ||
      account.userId === currentAccount.value?.userId,
  })),
);

/**
 * 加载已提交关键词的服务端分页；请求层负责提示，界面保留失败重试入口。
 * 只允许最后一次查询更新数据、失败和 loading 状态，关闭也会使序号失效。
 * 查询开始移除旧记录，避免用户误将上一页账号当作新结果进行切换。
 */
async function loadAccounts(): Promise<void> {
  const activeRequest = ++requestId;
  loading.value = true;
  loadFailed.value = false;
  accounts.value = [];
  try {
    const result = await getSwitchableAccountsApi({
      pageNo: pageNo.value,
      pageSize: pageSize.value,
      keyword: keyword.value,
    });
    // 关闭或新查询后，不再接收本次结果。
    if (activeRequest !== requestId) return;
    currentAccount.value = result.currentAccount;
    accounts.value = result.list;
    pageNo.value = result.pageNo;
    pageSize.value = result.pageSize;
    total.value = result.total;
  } catch {
    if (activeRequest === requestId) loadFailed.value = true;
  } finally {
    if (activeRequest === requestId) loading.value = false;
  }
}

/**
 * 商户名称查询回到第一页，翻页继续使用已提交关键词。
 * 搜索不在列表加载期间加锁，允许新查询取代慢请求；切换期间必须保持禁用。
 */
function handleSearch(): void {
  if (isSwitching.value) return;
  keyword.value = query.value.trim();
  pageNo.value = 1;
  void loadAccounts();
}

/** 使用服务端分页，不过滤当前账号，保证总数和当前页一致。 */
function handlePageChange(page: number): void {
  if (isSwitching.value) return;
  pageNo.value = page;
  void loadAccounts();
}

/** 查询失败重新请求当前页，不将失败展示为成功的空数据。 */
function handleRetry(): void {
  if (!isSwitching.value) void loadAccounts();
}

/**
 * 使用行账号 ID 切换会话，成功后重载隔离旧账号内存。
 * 失败保留弹窗并恢复操作；成功不解除锁，防止页面卸载前发出第二次切换。
 * 不在旧页面执行用户资料刷新、动态菜单注册或 SPA 导航。
 */
async function handleSwitch(account: HeaderMerchant): Promise<void> {
  // 加载中或切换中不能使用旧记录发起额外会话请求，当前账号也不允许切换。
  if (
    isSwitching.value ||
    loading.value ||
    loadFailed.value ||
    account.userId === currentAccount.value?.userId
  )
    return;
  switchingUserId.value = account.userId;
  try {
    await switchAccountApi(account.userId);
  } catch {
    // 请求层已提示错误，只恢复交互，避免重复消息。
    switchingUserId.value = null;
    return;
  }
  // 成功后保持禁用直至卸载，不在旧会话中获取资料或执行 SPA 导航。
  reloadMerchantSession();
}

/** 切换过程中不能关闭，避免用户继续操作旧账号页面。 */
function handleClose(): void {
  if (isSwitching.value) return;
  emit("update:open", false);
}

// 每次打开重新查询第一页，关闭后忽略尚未完成的请求。
watch(
  () => props.open,
  (open) => {
    ++requestId;
    query.value = "";
    keyword.value = "";
    pageNo.value = 1;
    total.value = 0;
    accounts.value = [];
    currentAccount.value = null;
    loading.value = false;
    loadFailed.value = false;
    if (open) void loadAccounts();
  },
  { immediate: true },
);
// 卸载使在途列表响应失效，不取消会改变 Cookie 的切换请求。
onScopeDispose(() => {
  ++requestId;
});
</script>

<template>
  <a-modal
    :open="open"
    :title="t('header.merchant.title')"
    :width="900"
    :closable="!isSwitching"
    :mask-closable="!isSwitching"
    :keyboard="!isSwitching"
    centered
    class="merchant-switch-modal"
    @cancel="handleClose"
  >
    <div class="msm-body">
      <h3 class="font-md msm-heading">{{ t("header.merchant.current") }}</h3>
      <div class="msm-row msm-row--heading font-sm">
        <span>{{ t("header.merchant.name") }}</span>
        <span>{{ t("header.merchant.contact") }}</span>
        <span>{{ t("header.merchant.loginName") }}</span>
        <span />
      </div>
      <a-spin :spinning="loading">
        <div v-if="currentAccount" class="msm-row">
          <span :title="currentAccount.name">{{
            currentAccount.name || DEFAULT_EMPTY_TEXT
          }}</span>
          <span>{{ currentAccount.contact || DEFAULT_EMPTY_TEXT }}</span>
          <span>{{ currentAccount.loginName || DEFAULT_EMPTY_TEXT }}</span>
          <a-button disabled>{{ t("header.merchant.current") }}</a-button>
        </div>
        <div class="msm-toolbar">
          <h3 class="font-md msm-heading">{{ t("header.merchant.others") }}</h3>
          <a-input-search
            v-model:value="query"
            class="msm-search"
            allow-clear
            size="middle"
            :disabled="isSwitching"
            :placeholder="t('header.merchant.search')"
            :aria-label="t('header.merchant.search')"
            @search="handleSearch"
          />
        </div>
        <div class="msm-list">
          <div v-for="item in rows" :key="item.userId" class="msm-row">
            <span :title="item.name">{{
              item.name || DEFAULT_EMPTY_TEXT
            }}</span>
            <span>{{ item.contact || DEFAULT_EMPTY_TEXT }}</span>
            <span>{{ item.loginName || DEFAULT_EMPTY_TEXT }}</span>
            <a-button
              :disabled="item.disabled"
              :loading="item.isPending"
              @click="handleSwitch(item)"
            >
              {{
                item.isCurrent
                  ? t("header.merchant.current")
                  : t("header.merchant.switch")
              }}
            </a-button>
          </div>
          <a-button v-if="loadFailed" @click="handleRetry">{{
            t("header.merchant.retry")
          }}</a-button>
          <a-empty
            v-else-if="!loading && !rows.length"
            :description="t('header.merchant.empty')"
          />
        </div>
      </a-spin>
      <a-pagination
        v-if="total > 0"
        class="msm-pagination"
        :current="pageNo"
        :page-size="pageSize"
        :total="total"
        :disabled="isSwitching || loading"
        :show-size-changer="false"
        @change="handlePageChange"
      />
    </div>
    <template #footer>
      <a-button :disabled="isSwitching" @click="handleClose">{{
        t("header.merchant.close")
      }}</a-button>
    </template>
  </a-modal>
</template>

<style scoped lang="less">
/* Modal 挂载到 body，通过专属根类限定满宽分隔线，不影响其他弹窗。 */
:global(.merchant-switch-modal .ant-modal-content) {
  padding: 0;
  overflow: hidden;
}
:global(.merchant-switch-modal .ant-modal-header) {
  margin-bottom: 0;
  padding: 20px 24px;
  border-bottom: 1px solid var(--dm-border-2);
}
:global(.merchant-switch-modal .ant-modal-body) {
  padding: 24px;
}
:global(.merchant-switch-modal .ant-modal-footer) {
  margin-top: 0;
  padding: 12px 24px;
  border-top: 1px solid var(--dm-border-2);
}
.msm-body {
  color: var(--dm-text);
}
.msm-heading {
  margin: 0;
  font-weight: 600;
}
/* 仅其他商户列表固定高度并滚动，保持标题与筛选入口可见。 */
.msm-list {
  height: 40vh;
  overflow-y: auto;
}
.msm-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) 100px;
  align-items: center;
  gap: 16px;
  min-height: 72px;
  border-bottom: 1px solid var(--dm-border-2);
}
.msm-row > span {
  overflow-wrap: anywhere;
}
.msm-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 24px;
}
.msm-search {
  width: 280px;
  max-width: 60%;
}
.msm-row--heading {
  min-height: 36px;
  color: var(--dm-text-3);
}
.msm-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
