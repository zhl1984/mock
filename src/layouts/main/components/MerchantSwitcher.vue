<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { SearchOutlined, SwapOutlined } from "@ant-design/icons-vue";
import {
  getDisplayMerchant,
  getSwitchableMerchants,
  switchDisplayMerchant,
  type DisplayMerchant,
  type SwitchableMerchant,
} from "@/api/merchant-switch";
import { TABLE_PAGE_SIZE, TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";

const { t } = useI18n();
const open = ref(false);
const loading = ref(false);
const failed = ref(false);
const switching = ref<number>();
const keyword = ref("");
const page = ref(1);
const pageSize = ref(TABLE_PAGE_SIZE);
const current = shallowRef<DisplayMerchant>();
const merchants = shallowRef<SwitchableMerchant[]>([]);
const currentName = computed(
  () => current.value?.name ?? t("header.merchant.defaultName"),
);
const currentItem = computed(() => merchants.value.find(isCurrentMerchant));
const filtered = computed(() => {
  const query = keyword.value.trim().toLocaleLowerCase();
  return merchants.value.filter((item) =>
    [item.name, item.contact, item.contactWay].some((value) =>
      value.toLocaleLowerCase().includes(query),
    ),
  );
});
const rows = computed(() =>
  filtered.value.slice(
    (page.value - 1) * pageSize.value,
    page.value * pageSize.value,
  ),
);

/** 后端尚未提供当前商户ID，默认展示名仅用于匹配UI当前项。 */
function isCurrentMerchant(item: SwitchableMerchant): boolean {
  return current.value?.id != null
    ? current.value.id === item.id
    : item.name === currentName.value;
}
/** 读取设计选择，失败时保留默认入口并提供错误反馈。 */
async function loadCurrent(): Promise<void> {
  try {
    current.value = (await getDisplayMerchant()) ?? undefined;
  } catch {
    message.error(t("header.merchant.loadFailed"));
  }
}
/** 打开弹窗读取真实管理列表；失败保留当前选择并允许重试。 */
async function handleLoad(): Promise<void> {
  if (loading.value) return;
  loading.value = true;
  failed.value = false;
  try {
    merchants.value = await getSwitchableMerchants();
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
/** 每次打开回到完整列表首页，不丢失已选商户。 */
function handleOpen(): void {
  open.value = true;
  keyword.value = "";
  page.value = 1;
  void handleLoad();
}
/** 选择写入成功才更新顶栏，失败保留弹窗供重试。 */
async function handleSwitch(item: SwitchableMerchant): Promise<void> {
  if (switching.value !== undefined || isCurrentMerchant(item)) return;
  switching.value = item.id;
  try {
    current.value = await switchDisplayMerchant(item);
    open.value = false;
  } catch (cause) {
    message.error(
      cause instanceof Error
        ? cause.message
        : t("header.merchant.switchFailed"),
    );
  } finally {
    switching.value = undefined;
  }
}
/** 保存期间保持弹窗，防止用户误以为切换已取消。 */
function handleClose(): void {
  if (switching.value === undefined) open.value = false;
}
/** 页大小更改回首页，沿用平台统一分页行为。 */
function handlePageChange(value: number, size: number): void {
  page.value = pageSize.value === size ? value : 1;
  pageSize.value = size;
}
/** 分页范围与公共表格使用相同国际化文案。 */
function formatTotal(total: number, range: [number, number]): string {
  return t("ruleCenter.pagination", { start: range[0], end: range[1], total });
}
watch(keyword, () => {
  page.value = 1;
});
onMounted(loadCurrent);
</script>

<template>
  <div class="merchant-switcher">
    <a-button
      type="text"
      class="ms-trigger items-center gap-8"
      :aria-label="t('header.merchant.title')"
      @click="handleOpen"
    >
      <span class="ms-trigger-name font-base" :title="currentName">{{
        currentName
      }}</span
      ><SwapOutlined />
    </a-button>
    <a-modal
      :open="open"
      :title="t('header.merchant.title')"
      :width="900"
      wrap-class-name="form-modal"
      centered
      :mask-closable="switching === undefined"
      :closable="switching === undefined"
      @cancel="handleClose"
    >
      <div class="ms-body">
        <h3 class="font-md font-bold m-0 m-b-16">
          {{ t("header.merchant.current") }}
        </h3>
        <div class="ms-row ms-row--current gap-16 pd-y-16">
          <span class="ms-name" :title="currentName">{{ currentName }}</span>
          <span class="ms-text" :title="currentItem?.contact">{{
            currentItem?.contact || "-"
          }}</span>
          <span class="ms-text" :title="currentItem?.contactWay">{{
            currentItem?.contactWay || "-"
          }}</span>
          <a-button disabled>{{ t("header.merchant.current") }}</a-button>
        </div>
        <div class="ms-toolbar flex-between items-center gap-16 m-t-24 m-b-16">
          <h3 class="font-md font-bold m-0">
            {{ t("header.merchant.others") }}
          </h3>
          <a-input
            v-model:value="keyword"
            class="ms-search"
            :placeholder="t('header.merchant.search')"
            :aria-label="t('header.merchant.search')"
            allow-clear
            ><template #suffix><SearchOutlined /></template
          ></a-input>
        </div>
        <a-spin :spinning="loading">
          <a-result
            v-if="failed"
            status="error"
            :title="t('header.merchant.loadFailed')"
            ><template #extra
              ><a-button @click="handleLoad">{{
                t("header.merchant.retry")
              }}</a-button></template
            ></a-result
          >
          <ul v-else-if="rows.length" class="ms-list m-0">
            <li
              v-for="item in rows"
              :key="item.id"
              class="ms-row gap-16 pd-y-16"
            >
              <span class="ms-name" :title="item.name">{{ item.name }}</span>
              <span class="ms-text" :title="item.contact">{{
                item.contact || "-"
              }}</span>
              <span class="ms-text" :title="item.contactWay">{{
                item.contactWay || "-"
              }}</span>
              <a-button
                :aria-label="
                  t(
                    isCurrentMerchant(item)
                      ? 'header.merchant.current'
                      : 'header.merchant.switch',
                  ) +
                  ' ' +
                  item.name
                "
                :disabled="isCurrentMerchant(item) || switching !== undefined"
                :loading="switching === item.id"
                @click="handleSwitch(item)"
                >{{
                  t(
                    isCurrentMerchant(item)
                      ? "header.merchant.current"
                      : "header.merchant.switch",
                  )
                }}</a-button
              >
            </li>
          </ul>
          <a-empty
            v-else-if="!loading"
            :description="t('header.merchant.empty')"
          />
        </a-spin>
        <div
          v-if="!failed && filtered.length"
          class="ms-pagination flex justify-end m-t-20"
        >
          <a-pagination
            :current="page"
            :page-size="pageSize"
            :total="filtered.length"
            :page-size-options="TABLE_PAGE_SIZE_OPTIONS"
            :show-total="formatTotal"
            show-size-changer
            @change="handlePageChange"
          />
        </div>
      </div>
      <template #footer
        ><a-button :disabled="switching !== undefined" @click="handleClose">{{
          t("header.merchant.close")
        }}</a-button></template
      >
    </a-modal>
  </div>
</template>

<style scoped>
.merchant-switcher {
  display: inline-flex;
  min-width: 0;
}
.ms-trigger {
  color: var(--dm-text-2);
  max-width: 240px;
}
.ms-trigger-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 仅由公共弹窗正文承载横纵滚动，避免内层因子像素溢出产生第二条滚动条。 */
.ms-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: center;
  min-width: 580px;
  border-bottom: 1px solid var(--dm-border-2);
}
.ms-name,
.ms-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ms-row > :deep(.ant-btn) {
  justify-self: end;
}
.ms-list {
  padding: 0;
  list-style: none;
}
.ms-search {
  width: 280px;
  max-width: 100%;
}
.ms-toolbar,
.ms-pagination {
  min-width: 580px;
}
</style>
