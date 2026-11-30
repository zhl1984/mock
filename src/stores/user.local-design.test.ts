import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getMemberInfoApi = vi.hoisted(() => vi.fn());

vi.mock("@/api/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/auth")>();
  return { ...actual, getMemberInfoApi };
});

import { useUserStore } from "@/stores/user";
import { getRoutes } from "@/router";
import type { MemberInfo } from "@/api/auth";

const LOCAL_SESSION_KEY = "local-design-admin-session";
const serverMember: MemberInfo = {
  id: 7,
  loginName: "server-user",
  userName: "服务端用户",
  roleId: 7,
  roleCode: "R1",
  roleName: "普通用户",
  workGroupId: null,
  workGroupName: null,
  jobDescription: null,
  menuTree: [],
};

beforeEach(() => {
  sessionStorage.clear();
  getMemberInfoApi.mockReset();
  setActivePinia(createPinia());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("local design admin session", () => {
  it.each([
    { dev: true, granted: false, visible: true },
    { dev: false, granted: false, visible: false },
    { dev: false, granted: true, visible: true },
  ])(
    "恢复已有会话后提示词菜单与路由一致：$dev / $granted",
    async ({ dev, granted, visible }) => {
      vi.stubEnv("DEV", dev);
      getMemberInfoApi.mockResolvedValue({
        ...serverMember,
        menuTree: granted
          ? [
              {
                id: 80,
                parentId: 0,
                menuName: "提示词模板",
                menuType: 2,
                permissionKey: "prompt-templates",
                children: [],
              },
            ]
          : [],
      } satisfies MemberInfo);

      const store = useUserStore();
      await store.initialize();

      expect(store.user?.loginName).toBe("server-user");
      const group = store.menus.find(
        ({ permissionKey }) => permissionKey === "configuration-management",
      );
      expect(
        group?.children.some(
          ({ permissionKey }) => permissionKey === "prompt-templates",
        ),
      ).toBe(visible);
      expect(
        getRoutes(store.menus)
          .map(({ name }) => name)
          .filter(
            (name) =>
              typeof name === "string" && name.startsWith("prompt-templates"),
          )
          .sort(),
      ).toEqual(
        visible
          ? [
              "prompt-templates",
              "prompt-templates-create",
              "prompt-templates-detail",
              "prompt-templates-edit",
            ]
          : [],
      );
    },
  );

  it("创建本地 admin 会话并提供设计页面权限", () => {
    const store = useUserStore();

    expect(store.setLocalDesignAdmin()).toBe(true);

    expect(store.user).toMatchObject({
      loginName: "admin",
      roleCode: "R0",
      roleName: "系统管理员",
    });
    expect(sessionStorage.getItem(LOCAL_SESSION_KEY)).toBe("1");
    expect(Object.fromEntries(Object.entries(sessionStorage))).toEqual({
      [LOCAL_SESSION_KEY]: "1",
    });
    expect(
      store.menus
        .flatMap((group) => group.children)
        .map((menu) => menu.permissionKey),
    ).toContain("label-management");
  });

  it("刷新后从开发会话标记恢复 admin 且不请求后端用户信息", async () => {
    sessionStorage.setItem(LOCAL_SESSION_KEY, "1");
    const store = useUserStore();

    await store.initialize();

    expect(getMemberInfoApi).not.toHaveBeenCalled();
    expect(store.user?.loginName).toBe("admin");
  });

  it("生产环境拒绝创建或恢复本地 admin 会话", async () => {
    vi.stubEnv("DEV", false);
    sessionStorage.setItem(LOCAL_SESSION_KEY, "1");
    getMemberInfoApi.mockResolvedValue({
      id: 7,
      loginName: "server-user",
      userName: "服务端用户",
      phone: null,
      email: null,
      roleId: 7,
      roleCode: "R1",
      roleName: "普通用户",
      workGroupId: null,
      workGroupName: null,
      jobDescription: null,
      menuTree: [],
    });
    const store = useUserStore();

    expect(store.setLocalDesignAdmin()).toBe(false);
    await store.initialize();

    expect(getMemberInfoApi).toHaveBeenCalledOnce();
    expect(store.user?.loginName).toBe("server-user");
    expect(sessionStorage.getItem(LOCAL_SESSION_KEY)).toBeNull();
  });

  it("清理会话时移除本地 admin 会话标记", () => {
    const store = useUserStore();
    store.setLocalDesignAdmin();

    store.clearSession();

    expect(store.user).toBeNull();
    expect(store.menus).toEqual([]);
    expect(sessionStorage.getItem(LOCAL_SESSION_KEY)).toBeNull();
  });
});
