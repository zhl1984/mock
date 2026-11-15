import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createModelConfigApi,
  getModelConfigDetailApi,
  getModelConfigPageApi,
  getModelLabelListApi,
  updateModelConfigApi,
} from "@/api/model-config";
import { mapModelRecord } from "@/views/model-config/record";

const { httpMock } = vi.hoisted(() => ({
  httpMock: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

vi.mock("@/api/http", () => ({ default: httpMock }));

describe("model config API adapter", () => {
  beforeEach(() => vi.clearAllMocks());

  it("forwards server-side access time sorting", async () => {
    httpMock.get.mockResolvedValueOnce({
      status: 200,
      data: {
        code: "0",
        message: "success",
        data: { list: [], pageNo: 1, pageSize: 10, total: 0 },
      },
    });

    await getModelConfigPageApi({
      ascSort: false,
      pageNo: 1,
      pageSize: 10,
      sortField: "createdAt",
    });

    expect(httpMock.get).toHaveBeenCalledWith("/models/page", {
      params: {
        ascSort: false,
        pageNo: 1,
        pageSize: 10,
        sortField: "createdAt",
      },
    });
  });

  it("maps a page record without the legacy labels field", () => {
    const record = mapModelRecord({
      accuracy: null,
      apiEndpoint: "https://model.example.com/vehicle",
      apiProtocol: "HTTP_JSON",
      createdAt: "2026-10-27T08:00:00Z",
      createdBy: 1,
      latestVersionId: 1,
      modelDesc: null,
      modelId: 12,
      modelName: "车辆模型",
      selfIterationEnabled: false,
      status: "ENABLED",
      updatedAt: "2026-10-27T08:00:00Z",
      updatedBy: 1,
      versionNo: "V1",
    });

    expect(record.labels).toEqual([]);
  });

  it("forwards the self-iteration enabled filter", async () => {
    httpMock.get.mockResolvedValueOnce({
      status: 200,
      data: {
        code: "0",
        message: "success",
        data: { list: [], pageNo: 1, pageSize: 10, total: 0 },
      },
    });

    await getModelConfigPageApi({
      pageNo: 1,
      pageSize: 10,
      selfIterationEnabled: true,
    });

    expect(httpMock.get).toHaveBeenCalledWith("/models/page", {
      params: {
        pageNo: 1,
        pageSize: 10,
        selfIterationEnabled: true,
      },
    });
  });

  it("submits the v0.8 create contract without legacy fields", async () => {
    httpMock.post.mockResolvedValueOnce({
      status: 200,
      data: { code: 0, message: "success", data: true },
    });
    const input = {
      apiEndpoint: "https://model.example.com/vehicle",
      apiKey: "",
      apiProtocol: "HTTP_JSON",
      designerIds: [1, 2],
      modelDesc: "车辆识别",
      modelName: "车辆模型",
      selfIterationEnabled: false,
    };

    await expect(createModelConfigApi(input)).resolves.toBe(true);
    expect(httpMock.post).toHaveBeenCalledWith("/models", input);
  });

  it("submits editable model identity and designer ids on update", async () => {
    httpMock.put.mockResolvedValueOnce({
      status: 200,
      data: { code: "0", message: "success", data: true },
    });
    const input = {
      apiEndpoint: "https://model.example.com/vehicle-v2",
      apiKey: "new-key",
      designerIds: [2, 3],
      modelDesc: "新版车辆识别",
      modelName: "车辆模型 v2",
      selfIterationEnabled: true,
    };

    await updateModelConfigApi(12, input);
    expect(httpMock.put).toHaveBeenCalledWith("/models/12", input);
  });

  it("queries model labels with an explicit v0.8 filter", async () => {
    httpMock.get.mockResolvedValueOnce({
      status: 200,
      data: { code: "0", message: "success", data: null },
    });

    await expect(getModelLabelListApi({ designerId: 3 })).resolves.toEqual([]);
    expect(httpMock.get).toHaveBeenCalledWith("/model-labels", {
      params: { designerId: 3 },
      redirectOnNotFound: false,
    });
  });

  it("rejects a successful HTTP response with a failed business code", async () => {
    httpMock.get.mockResolvedValueOnce({
      status: 200,
      data: { code: "220001", message: "模型不存在", data: null },
    });

    await expect(getModelConfigDetailApi(99)).rejects.toThrow("模型不存在");
  });
});
