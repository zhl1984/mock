import { computed } from "vue";
import { useUserStore } from "@/stores/user";
import { deepEach } from "@/utils/tree";

/** 模型入口迁移后，继续沿用检索配置原有的管理员授权。 */
export function useSearchSettingsAccess() {
  const user = useUserStore();
  const permissions = computed(() => {
    const keys: string[] = [];
    deepEach(user.menus, (node) => {
      keys.push(node.permissionKey);
    });
    return keys;
  });
  const role = computed(() => user.user?.roleCode ?? "");
  const admin = computed(
    () =>
      role.value === "R0" ||
      (import.meta.env.DEV && permissions.value.includes("search-settings")),
  );
  return { admin, permissions, role };
}
