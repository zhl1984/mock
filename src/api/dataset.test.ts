import { beforeEach, describe, expect, it, vi } from "vitest";

import http from "@/api/http";
import {
  createDatasetImportApi,
  getDatasetListApi,
  getDatasetTypesApi,
  startDatasetImportApi,
} from "@/api/dataset";

vi.mock("@/api/http", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const mockedHttp = vi.mocked(http);

describe("dataset API", () => {
  beforeEach(() => vi.resetAllMocks());

  it("loads dataset type and format options", async () => {
    mockedHttp.get.mockResolvedValueOnce({
      data: { code: "0", message: "success", data: [{ code: "TYPE" }] },
    });

    await expect(getDatasetTypesApi()).resolves.toEqual({
      code: "0",
      message: "success",
      data: [{ code: "TYPE" }],
    });
    expect(mockedHttp.get).toHaveBeenCalledWith("/dataset-types");
  });

  it("creates an import record with source metadata", async () => {
    const input = {
      datasetName: "demo",
      description: null,
      dataType: "TYPE",
      dataFormat: "FORMAT",
      source: { fileName: "demo.zip", sizeBytes: 12 },
    };
    mockedHttp.post.mockResolvedValueOnce({
      data: { code: "0", message: "success", data: { importId: 2 } },
    });

    await expect(createDatasetImportApi(input)).resolves.toEqual({
      code: "0",
      message: "success",
      data: { importId: 2 },
    });
    expect(mockedHttp.post).toHaveBeenCalledWith("/dataset-imports", input);
  });

  it("starts an import by path id", async () => {
    mockedHttp.post.mockResolvedValueOnce({
      data: {
        code: "0",
        message: "success",
        data: { importId: 2, status: "RUNNING" },
      },
    });

    await expect(startDatasetImportApi(2)).resolves.toEqual({
      code: "0",
      message: "success",
      data: { importId: 2, status: "RUNNING" },
    });
    expect(mockedHttp.post).toHaveBeenCalledWith("/dataset-imports/2/start");
  });

  it("extracts only dataset summaries from one full-page response", async () => {
    const dataset = {
      id: 1,
      name: "demo",
      dataType: "TYPE",
      status: null,
      itemCount: 0,
      projectReferenceCount: 0,
      description: null,
      isDeleted: false,
      createdAt: null,
      updatedAt: null,
    };
    mockedHttp.get.mockResolvedValueOnce({
      data: {
        code: "0",
        message: "success",
        data: {
          pageNo: 1,
          pageSize: 10,
          total: 1,
          hasRunningImport: true,
          list: [{ dataset, importRecord: { id: 3 } }],
        },
      },
    });

    await expect(getDatasetListApi()).resolves.toEqual({
      code: "0",
      message: "success",
      data: {
        pageNo: 1,
        pageSize: 10,
        total: 1,
        hasRunningImport: true,
        list: [{ dataset, importRecord: { id: 3 } }],
      },
    });
    expect(mockedHttp.get).toHaveBeenCalledWith("/datasets", {
      params: { pageNo: 1, pageSize: 10_000 },
    });
  });
});
