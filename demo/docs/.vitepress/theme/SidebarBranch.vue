<script setup lang="ts">
import { computed } from "vue";
import { useRoute, withBase } from "vitepress";
import type { DefaultTheme } from "vitepress/theme";
interface MenuItem extends Omit<DefaultTheme.SidebarItem, "items"> {
  status?: "planned" | "developing" | "released";
  items?: MenuItem[];
}
const props = withDefaults(
  defineProps<{ items: MenuItem[]; level?: number; group?: string }>(),
  { level: 0, group: "root" },
);
const route = useRoute();
const labels = { planned: "规划中", developing: "开发中", released: "已上线" };
/** 递归路径匹配让嵌套的两侧分组随当前页面自动展开。 */
function contains(item: MenuItem): boolean {
  return (
    (!!item.link &&
      withBase(item.link).replace(/\.html$/, "") ===
        route.path.replace(/\.html$/, "")) ||
    !!item.items?.some(contains)
  );
}
/** 配置预先转换展示字段，模板仅负责渲染稳定层级。 */
const entries = computed(() =>
  props.items.map((item) => {
    const [title, ...api] = (item.text || "").split(" · ");
    return {
      ...item,
      title,
      api: api.join(" · "),
      active: contains(item),
      href: withBase(item.link || "/"),
      label: item.status ? labels[item.status] : "",
    };
  }),
);
</script>
<template>
  <div class="sidebar-branch" :class="{ 'sb-root': level === 0 }">
    <template v-for="item in entries" :key="item.text">
      <details
        v-if="item.items"
        :name="`docs-${group}`"
        :open="item.active"
        class="sb-group"
      >
        <summary
          class="sb-heading"
          :class="{ 'sb-heading--root': level === 0 }"
        >
          {{ item.title }}
        </summary>
        <SidebarBranch
          :items="item.items"
          :level="level + 1"
          :group="`${group}-${item.text}`"
        />
      </details>
      <a
        v-else
        :href="item.href"
        :title="item.text"
        :aria-current="item.active ? 'page' : undefined"
        class="sb-link"
        :class="{ 'sb-link--active': item.active }"
        ><span class="sb-row"
          ><span>{{ item.title }}</span
          ><span
            v-if="item.status"
            class="sb-status"
            :class="`sb-status--${item.status}`"
            >{{ item.label }}</span
          ></span
        ><span v-if="item.api" class="sb-api">{{ item.api }}</span></a
      >
    </template>
  </div>
</template>
<style scoped>
.sidebar-branch {
  padding-left: 8px;
}
.sb-root {
  padding-left: 0;
}
.sb-group {
  margin: 2px 0;
}
.sb-heading {
  display: flex;
  justify-content: space-between;
  padding: 6px 8px;
  cursor: pointer;
  font-size: 0.8125rem;
  font-weight: 600;
  list-style: none;
}
.sb-heading--root {
  padding: 9px 8px;
  font-size: 0.9375rem;
}
.sb-heading::-webkit-details-marker {
  display: none;
}
.sb-heading::after {
  content: "›";
  color: var(--vp-c-text-3);
}
.sb-group[open] > .sb-heading::after {
  transform: rotate(90deg);
}
.sb-link {
  display: block;
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 0.8125rem;
  line-height: 20px;
  color: var(--vp-c-text-2);
}
.sb-link:hover,
.sb-link--active {
  color: var(--vp-c-brand-1);
}
.sb-link--active {
  background: var(--vp-c-brand-soft);
}
.sb-row {
  display: flex;
  justify-content: space-between;
  gap: 6px;
}
.sb-api {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--vp-font-family-mono);
  font-size: 0.6875rem;
  color: var(--vp-c-text-3);
}
.sb-status {
  flex-shrink: 0;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 0.625rem;
  line-height: 16px;
  background: var(--vp-c-default-soft);
}
.sb-status--developing {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}
.sb-status--released {
  color: var(--vp-c-green-1);
  background: var(--vp-c-green-soft);
}
</style>
