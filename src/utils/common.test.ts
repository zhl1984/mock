import { beforeEach, describe, expect, it, vi } from "vitest";

const getOhifUidMock = vi.hoisted(() => vi.fn());
const messageMock = vi.hoisted(() => ({ warning: vi.fn() }));

vi.mock("@/api/annotation-task", () => ({
  getAnnotationTaskOhifStudyInstanceUidApi: getOhifUidMock,
}));
vi.mock("ant-design-vue", () => ({
  message: messageMock,
}));

import { goToScenarioWorkbench } from "@/utils/common";

describe("goToScenarioWorkbench", () => {
  const openMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("open", openMock);
  });

  it("opens CT workbench with queried studyInstanceUID", async () => {
    getOhifUidMock.mockResolvedValueOnce(
      "1.2.840.113820.106.2616.120260611113313667",
    );
    await goToScenarioWorkbench("CT_DESIGNER", {
      taskId: 9001,
      itemId: 5003,
      taskType: "annotation",
      status: "inProgress",
    });
    expect(getOhifUidMock).toHaveBeenCalledWith("5003");
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).toContain("taskId=9001");
    expect(openedUrl).not.toContain("mode=");
    expect(openedUrl).toContain(
      "StudyInstanceUIDs=1.2.840.113820.106.2616.120260611113313667",
    );
    expect(openedUrl).toContain("taskType=annotation");
    expect(openMock).toHaveBeenCalledWith(
      openedUrl,
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("opens completed annotation workbench as readonly", async () => {
    getOhifUidMock.mockResolvedValueOnce("1.2.3");
    await goToScenarioWorkbench("CT_DESIGNER", {
      taskId: 9001,
      itemId: 5003,
      taskType: "annotation",
      status: "completed",
    });
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).toContain("taskId=9001");
    expect(openedUrl).toContain("mode=readonly");
  });

  it("does not open CT workbench when OHIF query fails", async () => {
    getOhifUidMock.mockRejectedValueOnce(new Error("OHIF 影像标识为空"));
    await goToScenarioWorkbench("CT_DESIGNER", {
      taskId: "9001",
      itemId: "5003",
      taskType: "annotation",
    });
    expect(openMock).not.toHaveBeenCalled();
    expect(messageMock.warning).toHaveBeenCalledWith("OHIF 影像标识为空");
  });

  it("does not query OHIF for point-cloud workbench", async () => {
    await goToScenarioWorkbench("3D_DY", {
      taskId: "9001",
      itemId: "5003",
      taskType: "review",
      status: "inProgress",
    });
    expect(getOhifUidMock).not.toHaveBeenCalled();
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).toContain("taskId=9001");
    expect(openedUrl).not.toContain("qualityTaskId=");
    expect(openedUrl).toContain("clipId=5003");
    expect(openedUrl).toContain("taskType=review");
    expect(openedUrl).toContain("mode=qc");
    expect(openMock).toHaveBeenCalledWith(
      openedUrl,
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("opens completed quality workbench as readonly", async () => {
    await goToScenarioWorkbench("3D_DY", {
      taskId: "9001",
      itemId: "5003",
      taskType: "review",
      status: "completed",
    });
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).toContain("taskId=9001");
    expect(openedUrl).not.toContain("qualityTaskId=");
    expect(openedUrl).toContain("mode=readonly");
    expect(openedUrl).not.toContain("mode=qc");
  });

  it("opens pending annotation workbench as readonly", async () => {
    await goToScenarioWorkbench("3D_DY", {
      taskId: 9001,
      itemId: 5003,
      taskType: "annotation",
      status: "pending",
    });
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).toContain("taskId=9001");
    expect(openedUrl).not.toContain("qualityTaskId=");
    expect(openedUrl).toContain("mode=readonly");
    expect(openedUrl).not.toContain("mode=qc");
  });

  it("opens rework review sample workbench in re mode", async () => {
    await goToScenarioWorkbench("3D_DY", {
      taskId: "9001",
      itemId: "5003",
      taskType: "review",
      status: "inProgress",
      sampleStatus: "reworkReview",
    });
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).not.toContain("sampleStatus=");
    expect(openedUrl).toContain("mode=re");
    expect(openedUrl).not.toContain("mode=qc");
    expect(openedUrl).not.toContain("mode=readonly");
  });

  it("keeps task mode when sample status is reworking", async () => {
    await goToScenarioWorkbench("3D_DY", {
      taskId: "9001",
      itemId: "5003",
      taskType: "annotation",
      status: "inProgress",
      sampleStatus: "reworking",
    });
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).not.toContain("sampleStatus=");
    expect(openedUrl).not.toContain("mode=");
  });

  it("opens pending review workbench as readonly", async () => {
    await goToScenarioWorkbench("3D_DY", {
      taskId: "9001",
      itemId: "5003",
      taskType: "review",
      status: "pending",
    });
    const openedUrl = String(openMock.mock.calls[0]?.[0]);
    expect(openedUrl).toContain("taskId=9001");
    expect(openedUrl).not.toContain("qualityTaskId=");
    expect(openedUrl).toContain("mode=readonly");
    expect(openedUrl).not.toContain("mode=qc");
  });
});
