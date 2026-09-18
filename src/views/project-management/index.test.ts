import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia } from "pinia";
import { i18n } from "@/locales";
import ProjectManagement from "./index.vue";

const {
  getProjectListApi,
  getProjectSampleStatisticsApi,
  getProjectStatisticsApi,
} = vi.hoisted(() => ({
  getProjectListApi: vi.fn(),
  getProjectSampleStatisticsApi: vi.fn(),
  getProjectStatisticsApi: vi.fn(),
}));
vi.mock("@/api/project", () => ({
  getProjectListApi,
  getProjectSampleStatisticsApi,
  getProjectStatisticsApi,
}));
vi.mock("@/components/Table/index.vue", () => {
  return {
    default: {
      emits: ["filter"],
      template: `<button class="paginate" @click="$emit('filter', { filters: {}, sorter: {}, pagination: { current: 2, pageSize: 20 } })" />`,
    },
  };
});
vi.mock("./components/ProjectDailyWorkloadChart.vue", () => {
  return { default: { template: "<div />" } };
});

const mountedApps: Array<() => void> = [];
describe("ProjectManagement", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
    getProjectListApi.mockResolvedValue({
      pageNo: 1,
      pageSize: 10,
      total: 0,
      list: [],
    });
    getProjectStatisticsApi.mockResolvedValue({
      total: 0,
      PROCESSING: 0,
      RUNNING: 0,
      COMPLETED: 0,
      FAILED: 0,
    });
    getProjectSampleStatisticsApi.mockResolvedValue({
      total: 0,
      byStatus: {
        PROCESSING: 0,
        RUNNING: 0,
        COMPLETED: 0,
        FAILED: 0,
      },
    });
  });
  afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

  it("loads statistics once while pagination only refreshes the project list", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.use(createPinia());
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectSampleStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectListApi).toHaveBeenCalledTimes(1);

    container.querySelector<HTMLButtonElement>(".paginate")?.click();
    await nextTick();
    await Promise.resolve();
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectSampleStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectListApi).toHaveBeenCalledTimes(2);
    expect(getProjectListApi).toHaveBeenLastCalledWith({
      pageNo: 2,
      pageSize: 20,
    });
  });
});
