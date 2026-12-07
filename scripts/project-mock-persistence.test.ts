import { expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMockFileApi } from "./mock-file-storage";

it("本地预览重启后保留描述和删除结果", async () => {
  const root = await mkdtemp(join(tmpdir(), "project-preview-"));
  let fileApi = createMockFileApi(root);
  try {
    vi.stubEnv("MODE", "development");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, options?: RequestInit) => {
        const prefix = "/__mock-data/records/";
        expect(url.startsWith(prefix)).toBe(true);
        const request = options?.body ? JSON.parse(String(options.body)) : {};
        const result = await fileApi({
          ...request,
          method: options?.method ?? "GET",
          key: decodeURIComponent(url.slice(prefix.length)),
        });
        return Response.json(result.body, { status: result.status });
      }),
    );
    vi.resetModules();
    const projects = await import("@/api/project");
    const { saveProjectDetailDesignChanges } = await import(
      "@/api/project-detail-design"
    );
    const code = "PJ202609230001";
    const query = { keyword: code, pageNo: 1, pageSize: 20 };
    const configured = {
      startDate: "2026-10-01",
      deadline: "2026-11-01",
      annotatorUserIds: [1001],
      qualityUserIds: {},
      memberNames: {},
    };
    for (const projectDesc of ["新描述\n第二行", ""]) {
      await saveProjectDetailDesignChanges(code, {
        ...configured,
        projectDesc,
      });
      fileApi = createMockFileApi(root);
      vi.resetModules();
      const reloaded = await import("@/api/project");
      expect(
        (await reloaded.getProjectListApi(query)).list[0]?.projectDesc,
      ).toBe(projectDesc);
      expect((await reloaded.getProjectDetailApi(code)).projectDesc).toBe(
        projectDesc,
      );
    }
    expect(await projects.deleteProjectApi(code)).toBe(true);
    fileApi = createMockFileApi(root);
    vi.resetModules();
    const reloaded = await import("@/api/project");
    const { getLocalProjectDetail } = await import(
      "@/mock/projects/detail-seed"
    );
    expect((await reloaded.getProjectListApi(query)).total).toBe(0);
    expect(await getLocalProjectDetail(code)).toBeNull();
    await expect(reloaded.getProjectDetailApi(code)).rejects.toThrow();
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(root, { recursive: true, force: true });
  }
});
