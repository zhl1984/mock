import { computed, ref } from "vue";

import { defineStore } from "pinia";

import type { MemberInfo } from "@/api/auth";
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from "@/constants/storage";

/** 判断未知数据是否包含可用的用户资料字段。 */
function isMemberInfo(value: unknown): value is MemberInfo {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const member = value as Partial<Record<keyof MemberInfo, unknown>>;

  return (
    typeof member.userId === "number" &&
    typeof member.loginName === "string" &&
    typeof member.userName === "string" &&
    typeof member.roleId === "number" &&
    typeof member.roleCode === "string" &&
    typeof member.roleName === "string" &&
    typeof member.status === "number"
  );
}

/** 从本地存储中读取用户信息，无效数据会被清理。 */
function getStoredUser(): MemberInfo | null {
  const value = localStorage.getItem(USER_STORAGE_KEY);

  if (!value) {
    return null;
  }

  try {
    const member: unknown = JSON.parse(value);

    if (isMemberInfo(member)) {
      return member;
    }

    localStorage.removeItem(USER_STORAGE_KEY);
    return null;
  } catch {
    localStorage.removeItem(USER_STORAGE_KEY);
    return null;
  }
}

export const useUserStore = defineStore("user", () => {
  const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY)?.trim() ?? "";
  const token = ref(storedToken);
  const user = ref<MemberInfo | null>(storedToken ? getStoredUser() : null);

  const isAuthenticated = computed(() => Boolean(token.value));

  /** 保存登录 Token 和可选的用户信息。 */
  function setAuthenticatedSession(value: string, member?: MemberInfo) {
    const normalizedToken = value.trim();

    if (!normalizedToken) {
      clearSession();
      return;
    }

    token.value = normalizedToken;
    localStorage.setItem(TOKEN_STORAGE_KEY, normalizedToken);

    if (member) {
      setUser(member);
      return;
    }

    user.value = null;
    localStorage.removeItem(USER_STORAGE_KEY);
  }

  /** 更新并持久化当前用户信息。 */
  function setUser(member: MemberInfo) {
    user.value = member;
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(member));
  }

  /** 清理当前用户的登录凭证和资料。 */
  function clearSession() {
    token.value = "";
    user.value = null;
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  }

  return {
    clearSession,
    isAuthenticated,
    setAuthenticatedSession,
    setUser,
    token,
    user,
  };
});
