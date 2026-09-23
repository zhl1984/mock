import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock("@/api/http", () => ({ default: httpMock }));

import { AuthApiError, loginApi } from "@/api/auth";

beforeEach(() => {
  httpMock.post.mockReset();
});

describe("login API", () => {
  it("保留后端登录业务错误码供开发登录降级判断", async () => {
    httpMock.post.mockResolvedValue({
      data: { code: "110004", message: "Role not found", data: null },
    });

    const request = loginApi({
      loginName: "admin",
      loginPassword: "valid-password",
      platform: 1,
    });

    await expect(request).rejects.toBeInstanceOf(AuthApiError);
    await expect(request).rejects.toMatchObject({
      code: "110004",
      message: "Role not found",
    });
  });
});
