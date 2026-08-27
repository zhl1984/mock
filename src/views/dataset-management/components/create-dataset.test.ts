import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildDatasetImportInput,
  getDefaultDatasetFormat,
  isDatasetFileExtensionAllowed,
  uploadDatasetSource,
} from "./create-dataset";

afterEach(() => vi.unstubAllGlobals());

describe("dataset import helpers", () => {
  it("selects the first backend format and handles an empty list", () => {
    expect(
      getDefaultDatasetFormat([
        { label: "Xtreme1 ZIP", value: "XTREME1" },
        { label: "Other", value: "OTHER" },
      ]),
    ).toBe("XTREME1");
    expect(getDefaultDatasetFormat([])).toBeUndefined();
  });

  it("validates file extensions case-insensitively against the selected format", () => {
    expect(isDatasetFileExtensionAllowed("demo.ZIP", ["zip", "tar"])).toBe(
      true,
    );
    expect(isDatasetFileExtensionAllowed("demo.csv", ["zip", "tar"])).toBe(
      false,
    );
    expect(isDatasetFileExtensionAllowed("demo", ["zip"])).toBe(false);
    expect(isDatasetFileExtensionAllowed("demo.bin", [])).toBe(true);
  });

  it("maps form and file metadata to the backend contract", () => {
    const file = new File(["data"], "demo.zip");
    expect(
      buildDatasetImportInput(
        {
          name: " demo ",
          description: " ",
          dataType: "TYPE",
          dataFormat: "ZIP",
        },
        file,
      ),
    ).toEqual({
      datasetName: "demo",
      description: null,
      dataType: "TYPE",
      dataFormat: "ZIP",
      source: { fileName: "demo.zip", sizeBytes: 4 },
    });
  });

  it("uploads with the exact signed target and rejects failed responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 403 });
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["data"], "demo.zip");
    const target = {
      method: "PUT",
      url: "https://upload.test",
      headers: { "Content-Type": "application/zip" },
      expiresInSeconds: 60,
    };
    await expect(uploadDatasetSource(target, file)).rejects.toThrow("403");
    expect(fetchMock).toHaveBeenCalledWith(target.url, {
      method: "PUT",
      headers: target.headers,
      body: file,
    });
  });
});
