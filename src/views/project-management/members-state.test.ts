import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createApp,
  effectScope,
  h,
  nextTick,
  reactive,
  type EffectScope,
  type VNode,
} from "vue";
import { Tree } from "ant-design-vue";
import { createPinia, setActivePinia } from "pinia";
import {
  getAssignablePermissionsApi,
  getMemberListApi,
  getRoleListApi,
  getWorkGroupListApi,
  type MemberRecordDto,
  type WorkGroupDto,
} from "@/api/member-management";
import { getScenarioListApi, type Scenario } from "@/api/scenario";
import { getQualityPlanDetailApi, type QualityPlan } from "@/api/quality-plan";
import { useMemberStore } from "@/stores/member";
import { useProjectMembers } from "./members-state";
import type {
  ProjectFormDraft,
  ProjectMemberForm,
  ProjectModalMode,
} from "./types";

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params?.levelName ? `${key}:${params.levelName}` : key,
  }),
}));
vi.mock("@/api/member-management", () => ({
  getAssignablePermissionsApi: vi.fn(),
  getMemberListApi: vi.fn(),
  getRoleListApi: vi.fn(),
  getWorkGroupListApi: vi.fn(),
}));
vi.mock("@/api/scenario", () => ({ getScenarioListApi: vi.fn() }));
vi.mock("@/api/quality-plan", () => ({
  getQualityPlanDetailApi: vi.fn(),
  getQualityPlanErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
}));

/** 成员身份故意覆盖不同角色，验证页面不再按角色剪裁。 */
function member(
  id: number,
  roleId: number,
  workGroupId: number | null,
): MemberRecordDto {
  return {
    id,
    roleId,
    workGroupId,
    userName: `成员${id}`,
    email: "",
    loginName: `user${id}`,
    phone: "",
    roleCode: "",
    roleName: "",
    workGroupName: "",
  };
}
/** 创建组数据，组 ID 与成员 ID 重合以覆盖命名空间边界。 */
function group(id: number): WorkGroupDto {
  return {
    id,
    groupName: `组${id}`,
    description: "",
    groupType: "ANNOTATION",
    memberCount: 0,
    members: [],
  };
}
/** 创建绑定真实接口字段的场景测试数据。 */
function scene(sceneId: number, qualityPlanId: number): Scenario {
  return {
    sceneId,
    qualityPlanId,
    sceneName: `场景${sceneId}`,
    sceneDesc: "",
    annotationTypeId: 1,
    annotationTypeName: "",
    qualityPlanName: "",
    labelModelMappings: [],
    ruleMappings: [],
  };
}
/** 生成不同级数，层级序号不依赖固定两级。 */
function plan(id: number, count: number): QualityPlan {
  return {
    id,
    name: `方案${id}`,
    description: "",
    levels: Array.from({ length: count }, (_, i) => ({
      draftKey: `level${i}`,
      name: `质检${i + 1}`,
      levelOrder: i + 1,
      scope: "full",
      executionMode: "single",
      assignmentMode: "automatic",
    })),
  };
}
/** 手动控制旧请求落后返回。 */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((accept) => {
    resolve = accept;
  });
  return { promise, resolve };
}
const scopes: EffectScope[] = [];
const unmounts: Array<() => void> = [];
/** 统一挂载原生树并登记清理，两类选择行为复用同一组件宿主。 */
function mountTree(render: () => VNode): HTMLElement {
  const container = document.createElement("div");
  const app = createApp({ render });
  app.mount(container);
  unmounts.push(() => app.unmount());
  return container;
}
/** 在 Vue 作用域中创建逻辑，并模拟父级实时回写，不依赖实现源码。 */
function setup(
  mode: ProjectModalMode = "create",
  initial?: ProjectMemberForm,
  activeFlow = "annotator",
) {
  const model = initial ?? { annotatorUserIds: [], qualityUserIds: {} };
  const draft: ProjectFormDraft = {
    basic: {
      projectName: "",
      projectDesc: "",
      ownerUserId: 1,
      deadline: "",
    },
    scene: { annotationTypeId: 1, sceneId: 1 },
    members: model,
    dataSource: {
      datasetId: undefined,
      dataType: "",
      batchSize: undefined,
      iterationEnabled: false,
      iterationConfig: { targetAccuracy: undefined, maxRounds: undefined },
    },
  };
  const props = reactive({
    mode,
    modelValue: model,
    draft,
    ownerUserId: draft.basic.ownerUserId,
  });
  const update = vi.fn((value: ProjectMemberForm) => {
    props.modelValue = value;
    props.draft.members = value;
  });
  const updateOwner = vi.fn((value: number | undefined) => {
    props.ownerUserId = value;
    props.draft.basic.ownerUserId = value;
  });
  const scope = effectScope();
  scopes.push(scope);
  const state = scope.run(() => useProjectMembers(props, update, updateOwner));
  if (!state) throw new Error("作用域未创建");
  // 旧用例显式进入标注环节；负责人用例保留页面默认的首张卡片。
  if (activeFlow !== "owner") state.handleFlowChange(activeFlow);
  return { props, update, updateOwner, scope, state };
}
/** 等待 Store、方案和父级回写构成的异步链。 */
async function flush() {
  for (let i = 0; i < 12; i += 1) await nextTick();
}

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
  vi.mocked(getAssignablePermissionsApi).mockResolvedValue([]);
  vi.mocked(getRoleListApi).mockResolvedValue([]);
  vi.mocked(getMemberListApi).mockResolvedValue({
    list: [member(1, 2, 1), member(2, 3, 1), member(3, 4, null)],
    total: 3,
    pageNo: 1,
    pageSize: 10000,
  });
  vi.mocked(getWorkGroupListApi).mockResolvedValue([group(1), group(2)]);
  vi.mocked(getScenarioListApi).mockResolvedValue({
    list: [scene(1, 10), scene(2, 10), scene(3, 20)],
    total: 3,
    pageNo: 1,
    pageSize: 10000,
  });
  vi.mocked(getQualityPlanDetailApi).mockImplementation(async (id) =>
    plan(id, id === 10 ? 3 : 1),
  );
});
afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  scopes.splice(0).forEach((scope) => scope.stop());
});

describe("新建项目团队成员", () => {
  it("默认负责人卡片勾选单选真实成员，分组不可勾选且独立于标注人数", async () => {
    const { props, state, updateOwner } = setup("create", undefined, "owner");
    expect(state.activeFlow.value).toBe("owner");
    state.ownerIds.value = [2];
    expect(updateOwner).not.toHaveBeenCalled();
    await flush();
    expect(state.flowItems.value[0]?.key).toBe("owner");
    expect(state.ownerTreeData.value[0]).toMatchObject({
      key: "group-1",
      disableCheckbox: true,
      selectable: false,
    });
    const container = mountTree(() =>
      h(Tree, {
        treeData: state.ownerTreeData.value,
        checkedKeys: state.ownerIds.value,
        checkable: true,
        checkStrictly: true,
        selectable: false,
        defaultExpandAll: true,
        onCheck: (
          _keys: unknown,
          info: { checked?: boolean; node: { key: string | number } },
        ) => {
          state.handleOwnerCheck(info.checked === true, info.node.key);
        },
      }),
    );
    await flush();
    updateOwner.mockClear();
    const checkboxes = container.querySelectorAll<HTMLElement>(
      ".ant-tree-checkbox",
    );
    expect(checkboxes).toHaveLength(4);
    expect(checkboxes[0]?.classList.contains("ant-tree-checkbox-disabled")).toBe(
      true,
    );
    checkboxes[0]?.click();
    await flush();
    expect(updateOwner).not.toHaveBeenCalled();
    checkboxes[2]?.click();
    await flush();
    expect(state.ownerIds.value).toEqual([2]);
    expect(props.draft.basic.ownerUserId).toBe(2);
    checkboxes[3]?.click();
    await flush();
    expect(state.ownerIds.value).toEqual([3]);
    expect(props.draft.basic.ownerUserId).toBe(3);
    checkboxes[3]?.click();
    await flush();
    expect(state.ownerIds.value).toEqual([]);
    expect(props.draft.basic.ownerUserId).toBeUndefined();
    checkboxes[2]?.click();
    await flush();
    expect(state.annotatorCount.value).toBe(0);
    expect(state.qualitySelectedCount.value).toBe(0);
    state.handleFlowChange("annotator");
    state.activeIds.value = [1, 3];
    expect(state.annotatorCount.value).toBe(2);
    expect(props.draft.basic.ownerUserId).toBe(2);
    state.handleFlowChange("owner");
    state.activeIds.value = [3];
    expect(props.draft.basic.ownerUserId).toBe(3);
    expect(state.getForm().annotatorUserIds).toEqual([1, 3]);
  });
  it("负责人过滤组和失效 ID，多选输入只保留一个有效成员", async () => {
    const { props, state } = setup("create", undefined, "owner");
    await flush();
    state.ownerIds.value = ["group-1", "1", 999, 2, 3];
    expect(state.ownerIds.value).toEqual([2]);
    expect(props.draft.basic.ownerUserId).toBe(2);
    state.ownerIds.value = ["group-1", 999];
    expect(state.ownerIds.value).toEqual([]);
    expect(props.draft.basic.ownerUserId).toBeUndefined();
  });
  it("缺少负责人时优先定位负责人卡片，补选后再校验标注人员", async () => {
    const { props, state } = setup();
    await flush();
    props.ownerUserId = undefined;
    props.draft.basic.ownerUserId = undefined;
    await expect(state.validate()).rejects.toThrow("ownerRequired");
    expect(state.activeFlow.value).toBe("owner");
    expect(state.flowItems.value[0]?.classes["pm-flow-item--error"]).toBe(true);
    state.ownerIds.value = [2];
    await expect(state.validate()).rejects.toThrow("annotatorRequired");
    expect(state.activeFlow.value).toBe("annotator");
    expect(state.flowItems.value[0]?.classes["pm-flow-item--error"]).toBe(
      false,
    );
  });
  it("原生树分组全选、半选、取消正确联动叶子且不提交组 ID", async () => {
    const { state } = setup();
    await flush();
    const container = mountTree(() =>
      h(Tree, {
        treeData: state.treeData.value,
        checkedKeys: state.activeIds.value,
        checkable: true,
        defaultExpandAll: true,
        "onUpdate:checkedKeys": (keys) => {
          state.activeIds.value = Array.isArray(keys) ? keys : keys.checked;
        },
      }),
    );
    await flush();
    const checkboxes =
      container.querySelectorAll<HTMLElement>(".ant-tree-checkbox");
    expect(checkboxes).toHaveLength(4);
    checkboxes[0]?.click();
    await flush();
    expect(state.getForm().annotatorUserIds).toEqual([1, 2]);
    checkboxes[1]?.click();
    await flush();
    expect(state.getForm().annotatorUserIds).toEqual([2]);
    expect(
      checkboxes[0]?.classList.contains("ant-tree-checkbox-indeterminate"),
    ).toBe(true);
    checkboxes[0]?.click();
    await flush();
    expect(state.getForm().annotatorUserIds).toEqual([2, 1]);
    checkboxes[0]?.click();
    await flush();
    expect(state.getForm().annotatorUserIds).toEqual([]);
  });
  it("全部环节共用全员树，隐藏空组并保留根成员，组 key 不进入参数", async () => {
    const { state, update } = setup();
    await flush();
    expect(state.treeData.value).toEqual([
      {
        key: "group-1",
        title: "组1",
        selectable: false,
        children: [
          { key: 1, title: "成员1" },
          { key: 2, title: "成员2" },
        ],
      },
      { key: 3, title: "成员3" },
    ]);
    expect(state.flowItems.value).toHaveLength(5);
    const tree = state.treeData.value;
    state.activeIds.value = ["group-1", 1, 2, 2, 999];
    expect(state.getForm().annotatorUserIds).toEqual([1, 2]);
    state.handleFlowChange("quality-1");
    expect(state.treeData.value).toBe(tree);
    expect(state.activeIds.value).toEqual([]);
    state.activeIds.value = [3];
    await flush();
    expect(state.getForm().qualityUserIds["1"]).toEqual([3]);
    expect(state.annotatorCount.value).toBe(2);
    expect(state.qualitySelectedCount.value).toBe(1);
    expect(update.mock.calls.length).toBeLessThan(5);
  });
  it("未就绪阻止提交，各动态环节必选并定位缺失环节", async () => {
    const { state } = setup();
    await expect(state.validate()).rejects.toThrow("loadingRequired");
    await flush();
    await expect(state.validate()).rejects.toThrow("annotatorRequired");
    state.activeIds.value = [1];
    await expect(state.validate()).rejects.toThrow("qualityRequired:质检1");
    expect(state.activeFlow.value).toBe("quality-1");
    for (let i = 1; i <= 3; i += 1) {
      state.handleFlowChange(`quality-${i}`);
      state.activeIds.value = [1];
    }
    expect(state.qualitySelectedCount.value).toBe(3);
    await expect(state.validate()).resolves.toBeUndefined();
    expect(state.validationError.value).toBe("");
  });
  it("同方案保留，不同方案清理质检但保留标注", async () => {
    const { props, state } = setup("create", {
      annotatorUserIds: [1],
      qualityUserIds: { "1": [2], "2": [3], "3": [1], "99": [2] },
    });
    await flush();
    props.draft.scene.sceneId = 2;
    await flush();
    expect(state.getForm().qualityUserIds).toEqual({
      "1": [2],
      "2": [3],
      "3": [1],
    });
    state.handleFlowChange("quality-3");
    props.draft.scene.sceneId = 3;
    await flush();
    expect(state.getForm()).toEqual({
      annotatorUserIds: [1],
      qualityUserIds: { "1": [] },
    });
    expect(state.activeFlow.value).toBe("annotator");
  });
  it.each(["create", "view"] as const)(
    "%s 模式显式校验将有效快照写回父草稿，避免提交过期成员",
    async (mode) => {
      const { props, state } = setup(mode, {
        annotatorUserIds: [1, 2],
        qualityUserIds: { "1": [1, 2], "2": [2, 3], "3": [1, 3] },
      });
      await flush();
      // 模拟成员刷新移除成员 2，仍有至少一名成员时校验应成功并清理父级旧值。
      const store = useMemberStore();
      store.members = store.members.filter((item) => item.id !== 2);
      expect(props.draft.members.annotatorUserIds).toEqual([1, 2]);
      await expect(state.validate()).resolves.toBeUndefined();
      expect(props.draft.members).toEqual({
        annotatorUserIds: [1],
        qualityUserIds: { "1": [1], "2": [3], "3": [1, 3] },
      });
    },
  );
  it("旧方案晚到不能覆盖新方案，卸载后不发布草稿", async () => {
    const old = deferred<QualityPlan>();
    vi.mocked(getQualityPlanDetailApi).mockReturnValueOnce(old.promise);
    const { props, state, scope, update } = setup();
    await flush();
    props.draft.scene.sceneId = 3;
    await flush();
    expect(state.flowItems.value).toHaveLength(3);
    old.resolve(plan(10, 3));
    await flush();
    expect(state.flowItems.value).toHaveLength(3);
    const late = deferred<QualityPlan>();
    vi.mocked(getQualityPlanDetailApi).mockReturnValueOnce(late.promise);
    props.draft.scene.sceneId = 1;
    await flush();
    const count = update.mock.calls.length;
    scope.stop();
    late.resolve(plan(10, 3));
    await flush();
    expect(update).toHaveBeenCalledTimes(count);
  });
  it("方案失败不能变成无质检，失败可重试，空成员仍不能提交", async () => {
    vi.mocked(getQualityPlanDetailApi).mockRejectedValueOnce(
      new Error("方案请求失败"),
    );
    const { state } = setup();
    await flush();
    expect(state.loadError.value).toBe("方案请求失败");
    await expect(state.validate()).rejects.toThrow("方案请求失败");
    await state.loadMemberContext();
    expect(state.loadError.value).toBe("");
    expect(state.flowItems.value).toHaveLength(5);
    useMemberStore().members = [];
    useMemberStore().tree = [];
    expect(state.treeData.value).toEqual([]);
    await expect(state.validate()).rejects.toThrow("ownerRequired");
  });
  it("无场景不能提交，查看模式不允许树事件更改选择", async () => {
    const { props, state, update, updateOwner } = setup("view", {
      annotatorUserIds: [1],
      qualityUserIds: { "1": [2] },
    });
    await flush();
    state.ownerIds.value = [3];
    state.handleFlowChange("owner");
    state.activeIds.value = [2];
    expect(props.draft.basic.ownerUserId).toBe(1);
    expect(updateOwner).not.toHaveBeenCalled();
    state.handleFlowChange("annotator");
    state.activeIds.value = [3];
    expect(state.getForm().annotatorUserIds).toEqual([1]);
    expect(update).not.toHaveBeenCalled();
    props.draft.scene.sceneId = undefined;
    await flush();
    await expect(state.validate()).rejects.toThrow("sceneRequired");
  });
});
