import { createPinia, setActivePinia } from "pinia";
import { expect, it } from "vitest";
import { loginApi } from "@/api/auth";
import { useUserStore } from "@/stores/user";
import { listPromptTemplates } from "@/api/prompt-templates";

/** 使用真实演示身份和内置存储验证分区，避免 mock 掉样例来源漏测初始化。 */
it("普通登录与管理员登录都有超过一页的初始提示词模板", async () => {
  setActivePinia(createPinia());
  for (const platform of [1, 2]) {
    const result = await loginApi({
      loginName: "admin",
      loginPassword: "demo123456",
      platform,
    });
    useUserStore().setUser(result.user!);
    const templates = await listPromptTemplates();
    expect(templates.length).toBeGreaterThan(20);
    expect(new Set(templates.flatMap((item) => item.types ?? [])).size).toBe(5);
    expect(
      templates.every((item) => item.name.trim() && item.prompt.trim()),
    ).toBe(true);
  }
});
