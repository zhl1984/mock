import { createApp, h, nextTick, ref } from "vue";
import { expect, it, vi } from "vitest";
import RoadIssueForm from "./RoadIssueForm.vue";
import type { QualitySession } from "../common/qualitySession";

const api = vi.hoisted(() => ({
  getQualityRecords: vi.fn(),
  saveQualityIssue: vi.fn(),
  updateQualityIssue: vi.fn(),
}));
vi.mock("../../api", () => ({ scenarioIframeApi: api }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("ant-design-vue", () => ({
  message: { success: vi.fn(), error: vi.fn() },
}));

/** 用公开的输入、提交和刷新事件覆盖保存与广播同到时的问题身份。 */
it("刷新在保存回执前到达时仍通知宿主，再次保存更新同一问题，失败保留草稿", async () => {
  const session: QualitySession = {
    dataSource: "real",
    sessionId: "s",
    taskId: "2",
    itemId: "3",
    itemName: "样本",
    qualityTaskId: "4",
    canCreate: true,
    target: {
      scope: "OBJECT",
      objectId: "runtime",
      annotationIds: ["runtime"],
      objectName: "对象",
    },
    location: { itemId: "3", annotationObjectId: "15" },
  };
  const issues: {
    id: number;
    annotationObjectId: number;
    description: string;
    issueLevel: string;
  }[] = [];
  const current = {
    qualityTaskId: 4,
    itemId: 3,
    itemName: "样本",
    editable: true,
    reviewerId: 1,
    issues,
  };
  api.getQualityRecords.mockResolvedValue({ current });
  let resolveSave!: (id: number) => void;
  api.saveQualityIssue.mockImplementation(
    () =>
      new Promise<number>((resolve) => {
        resolveSave = resolve;
      }),
  );
  api.updateQualityIssue
    .mockRejectedValueOnce(new Error("保存请求失败"))
    .mockResolvedValueOnce(undefined);
  const saved = vi.fn();
  const refresh = ref(0);
  const app = createApp(() =>
    h(RoadIssueForm, {
      session,
      inline: true,
      refreshKey: refresh.value,
      validate: async () => {},
      onSaved: saved,
    }),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  const root = document.createElement("div");
  app.mount(root);
  try {
    await nextTick();
    const input = root.querySelector("textarea")!;
    const form = root.querySelector("form")!;
    const submit = () =>
      form.dispatchEvent(new Event("submit", { cancelable: true }));
    input.value = "  对象错位  ";
    input.dispatchEvent(new Event("input"));
    submit();
    await vi.waitFor(() =>
      expect(api.saveQualityIssue).toHaveBeenCalledWith(
        "4",
        expect.objectContaining({
          annotationObjectId: 15,
          description: "对象错位",
        }),
      ),
    );
    refresh.value++;
    await nextTick();
    expect(api.getQualityRecords).toHaveBeenCalledTimes(1);
    issues.push({
      id: 21,
      annotationObjectId: 15,
      description: "对象错位",
      issueLevel: "MUST_FIX",
    });
    resolveSave(21);
    await vi.waitFor(() =>
      expect(saved).toHaveBeenCalledExactlyOnceWith(21, "s"),
    );
    expect(api.getQualityRecords).toHaveBeenCalledTimes(2);
    input.value = "再次修改";
    input.dispatchEvent(new Event("input"));
    submit();
    await vi.waitFor(() =>
      expect(api.updateQualityIssue).toHaveBeenCalledWith("4", 21, {
        description: "再次修改",
        issueLevel: "MUST_FIX",
      }),
    );
    expect(input.value).toBe("再次修改");
    expect(saved).toHaveBeenCalledTimes(1);
    submit();
    await vi.waitFor(() => expect(saved).toHaveBeenCalledTimes(2));
    expect(api.saveQualityIssue).toHaveBeenCalledTimes(1);
  } finally {
    app.unmount();
    vi.unstubAllGlobals();
  }
});

it("样本在保存中重开时清理旧草稿，旧回执仍携带发起会话并回读已保存批注", async () => {
  const session = ref<QualitySession>({
    dataSource: "real",
    sessionId: "first",
    taskId: "2",
    itemId: "3",
    itemName: "样本",
    qualityTaskId: "4",
    canCreate: true,
    target: { scope: "SAMPLE", itemId: "3" },
  });
  api.getQualityRecords.mockReset().mockResolvedValue({
    current: {
      qualityTaskId: 4,
      itemId: 3,
      itemName: "样本",
      editable: true,
      issues: [],
    },
  });
  let finish!: (issueId: number) => void;
  api.saveQualityIssue
    .mockReset()
    .mockImplementation(
      () => new Promise<number>((resolve) => (finish = resolve)),
    );
  const saved = vi.fn();
  const app = createApp(() =>
    h(RoadIssueForm, {
      session: session.value,
      refreshKey: 0,
      validate: async () => {},
      onSaved: saved,
    }),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  const root = document.createElement("div");
  app.mount(root);
  try {
    const input = root.querySelector("textarea")!;
    await vi.waitFor(() => expect(input.disabled).toBe(false));
    input.value = "待保存的样本问题";
    input.dispatchEvent(new Event("input"));
    root
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    session.value = { ...session.value, sessionId: "second" };
    await nextTick();
    expect(input.value).toBe("");
    expect(input.disabled).toBe(true);
    expect(api.getQualityRecords).toHaveBeenCalledTimes(1);
    api.getQualityRecords.mockResolvedValue({
      current: {
        qualityTaskId: 4,
        itemId: 3,
        itemName: "样本",
        editable: true,
        issues: [
          {
            id: 31,
            annotationObjectId: null,
            description: "已保存的样本问题",
            issueLevel: "MUST_FIX",
          },
        ],
      },
    });
    finish(31);
    await vi.waitFor(() =>
      expect(saved).toHaveBeenCalledExactlyOnceWith(31, "first"),
    );
    await vi.waitFor(() => expect(input.value).toBe("已保存的样本问题"));
    expect(input.disabled).toBe(false);
  } finally {
    app.unmount();
    vi.unstubAllGlobals();
  }
});
