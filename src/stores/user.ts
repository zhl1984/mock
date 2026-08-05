import { ref } from "vue";

import { defineStore } from "pinia";

import { getMemberInfoApi, type MemberInfo } from "@/api/auth";

const USER: MemberInfo | null = import.meta.env.DEV ? {
  userId: 1,
  loginName: 'ADMIN',
  userName: 'ADMIN',
  phone: '18012345678',
  email: '18012345678@163.com',
  roleId: 1,
  roleCode: 'ADMIN',
  roleName: 'ADMIN',
  status: 1
} : null

export const useUserStore = defineStore("user", () => {
  const user = ref<MemberInfo | null>(USER);
  let initializationPromise: Promise<void> | null = null;

  /** 用户资料为空时通过 HttpOnly Cookie 获取最新用户资料。 */
  function initialize(): Promise<void> {
    if (user.value) {
      return Promise.resolve();
    }

    if (initializationPromise) {
      return initializationPromise;
    }

    initializationPromise = getMemberInfoApi()
      .then((member) => {
        user.value = member;
      })
      .catch(() => {
        user.value = null;
      })
      .finally(() => {
        initializationPromise = null;
      });

    return initializationPromise;
  }

  /** 登录成功后仅更新内存用户资料，凭证由服务端 Cookie 管理。 */
  function setUser(member: MemberInfo) {
    user.value = member;
  }

  /** 清理内存中的用户资料，不尝试读取或删除 HttpOnly Cookie。 */
  function clearSession() {
    user.value = null;
  }

  return {
    clearSession,
    initialize,
    setUser,
    user,
  };
});
