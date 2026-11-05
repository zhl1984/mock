<script setup lang="ts">
import { computed } from "vue";
import { useData, useRoute, withBase } from "vitepress";
import type { DefaultTheme } from "vitepress/theme";

const { theme } = useData();
const route = useRoute();
type MenuStatus = "planned" | "developing" | "released";
interface MenuItem extends Omit<DefaultTheme.SidebarItem, "items"> {
  status?: MenuStatus;
  items?: MenuItem[];
}
const statusLabels: Record<MenuStatus, string> = {
  planned: "规划中",
  developing: "开发中",
  released: "已上线",
};
const groups = computed(() => theme.value.sidebar as MenuItem[]);
/** 将现有中文与 API 标识拆为固定两层，普通文档入口保持单行。 */
function menuLabel(item: MenuItem) {
  const [title, ...parts] = (item.text || "").split(" · ");
  return { title, api: parts.join(" · ") };
}
/** 递归匹配当前页面，路由变化后仅展开所属模块。 */
function containsPage(item: DefaultTheme.SidebarItem): boolean {
  return (
    (!!item.link &&
      withBase(item.link).replace(/\.html$/, "") ===
        route.path.replace(/\.html$/, "")) ||
    !!item.items?.some(containsPage)
  );
}
</script>

<template>
  <div :key="route.path" class="docs-sidebar-nav">
    <template v-for="group in groups" :key="group.text">
      <a
        v-if="!group.items"
        class="dsn-overview"
        :href="withBase(group.link || '/')"
        >{{ group.text }}</a
      >
      <details
        v-else
        name="docs-module"
        :open="containsPage(group)"
        class="dsn-group"
      >
        <summary class="dsn-heading">{{ group.text }}</summary>
        <div class="dsn-content">
          <template v-for="item in group.items" :key="item.text">
            <details
              v-if="item.items"
              :name="`docs-subgroup-${group.text}`"
              :open="containsPage(item)"
              class="dsn-subgroup"
            >
              <summary class="dsn-heading dsn-subheading">
                {{ item.text }}
              </summary>
              <a
                v-for="child in item.items"
                :key="child.link"
                class="dsn-link dsn-link--nested"
                :class="{ 'dsn-link--active': containsPage(child) }"
                :aria-current="containsPage(child) ? 'page' : undefined"
                :href="withBase(child.link || '/')"
                :title="child.text"
                ><span class="dsn-label-row"
                  ><span>{{ menuLabel(child).title }}</span
                  ><span
                    v-if="child.status"
                    class="dsn-status"
                    :class="`dsn-status--${child.status}`"
                    >{{ statusLabels[child.status] }}</span
                  ></span
                ><span v-if="menuLabel(child).api" class="dsn-api">{{
                  menuLabel(child).api
                }}</span></a
              >
            </details>
            <a
              v-else
              class="dsn-link"
              :class="{ 'dsn-link--active': containsPage(item) }"
              :aria-current="containsPage(item) ? 'page' : undefined"
              :href="withBase(item.link || '/')"
              >{{ item.text }}</a
            >
          </template>
        </div>
      </details>
    </template>
  </div>
</template>

<style scoped>
.docs-sidebar-nav {
  padding-top: 8px;
}
.dsn-overview {
  display: block;
  padding: 8px 8px 14px;
  font-size: 0.875rem;
}
.dsn-group {
  margin: 2px 0;
}
.dsn-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 8px;
  cursor: pointer;
  font-size: 0.9375rem;
  font-weight: 600;
  list-style: none;
}
.dsn-heading::-webkit-details-marker {
  display: none;
}
.dsn-heading::after {
  content: "›";
  color: var(--vp-c-text-3);
  transform: rotate(0);
}
.dsn-group[open] > .dsn-heading::after,
.dsn-subgroup[open] > .dsn-heading::after {
  transform: rotate(90deg);
}
.dsn-content {
  padding: 0 0 6px 8px;
}
.dsn-subheading {
  padding: 6px 8px;
  font-size: 0.875rem;
  font-weight: 500;
}
.dsn-link {
  display: block;
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 0.8125rem;
  line-height: 20px;
  color: var(--vp-c-text-2);
  overflow-wrap: anywhere;
}
.dsn-link--nested {
  padding-left: 16px;
}
.dsn-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.dsn-api {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--vp-font-family-mono);
  font-size: 0.6875rem;
  line-height: 18px;
  color: var(--vp-c-text-3);
}
.dsn-status {
  flex-shrink: 0;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 0.625rem;
  line-height: 16px;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
}
.dsn-status--developing {
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}
.dsn-status--released {
  background: var(--vp-c-green-soft);
  color: var(--vp-c-green-1);
}
.dsn-link:hover {
  color: var(--vp-c-brand-1);
}
.dsn-link--active {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}
</style>
