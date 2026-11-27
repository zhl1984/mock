import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthApiError,
  getMemberInfoApi,
  loginApi,
  loginWithVerificationCodeApi,
  logoutApi,
  requestVerificationCodeApi,
} from "@/api/auth";

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe("UI mock authentication", () => {
  it("accepts demo credentials and restores the account from a fresh module", async () => {
    const { user } = await loginApi({
      loginName: "admin",
      loginPassword: "demo123456",
      platform: 2,
    });
    expect(user).toMatchObject({ roleCode: "R0", merchantId: null });
    expect(user?.menuTree.length).toBeGreaterThan(0);
    vi.resetModules();
    const reloaded = await import("@/api/auth");
    expect(await reloaded.getMemberInfoApi()).toEqual(user);
    expect(Object.values(sessionStorage)).not.toContain("demo123456");
    await reloaded.logoutApi();
    await expect(reloaded.getMemberInfoApi()).rejects.toMatchObject({
      code: "401",
    });
  });

  it("rejects bad credentials and leaves the browser signed out", async () => {
    await expect(
      loginApi({ loginName: "admin", loginPassword: "wrong", platform: 1 }),
    ).rejects.toBeInstanceOf(AuthApiError);
    await expect(getMemberInfoApi()).rejects.toMatchObject({ code: "401" });
    await logoutApi();
  });

  it("validates the demonstration phone and code", async () => {
    await requestVerificationCodeApi("13800138000");
    await expect(
      loginWithVerificationCodeApi("13800138000", "123456", 1),
    ).rejects.toBeInstanceOf(AuthApiError);
    await expect(
      loginWithVerificationCodeApi("13800138000", "999999", 1),
    ).resolves.toMatchObject({ user: { loginName: "admin", merchantId: 40 } });
  });
});

it("新工作台标签页无需重复登录，退出同时清理共享标识", async () => {
  await loginApi({
    loginName: "admin",
    loginPassword: "demo123456",
    platform: 1,
  });
  sessionStorage.clear();
  expect((await getMemberInfoApi()).roleCode).toBe("R0");
  await logoutApi();
  await expect(getMemberInfoApi()).rejects.toMatchObject({ code: "401" });
});
