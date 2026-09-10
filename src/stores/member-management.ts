import { readonly, ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import { getMemberListApi, getWorkGroupListApi, type MemberRecordDto, type WorkGroupDto } from "@/api/member-management";

type LoadStatus = "uninitialized" | "loading" | "initialized";
const PAGE_SIZE = 10000;

export const useMemberManagementStore = defineStore("member-management", () => {
  const members = shallowRef<MemberRecordDto[]>([]);
  const groups = shallowRef<WorkGroupDto[]>([]);
  const status = ref<LoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;

  /** 一次性加载成员与工作分组，合并并发初始化请求，供成员和分组页面共享。 */
  function initialize(): Promise<void> {
    if (status.value === "initialized") return Promise.resolve();
    if (loadingPromise) return loadingPromise;
    status.value = "loading";
    loadingPromise = Promise.all([
      getMemberListApi({ pageNo: 1, pageSize: PAGE_SIZE }),
      getWorkGroupListApi(),
    ]).then(([memberResult, groupResult]) => {
      members.value = memberResult.list ?? [];
      groups.value = groupResult ?? [];
      status.value = "initialized";
    }).catch((error: unknown) => {
      status.value = "uninitialized";
      throw error;
    }).finally(() => { loadingPromise = null; });
    return loadingPromise;
  }

  /** CRUD 成功后整体刷新成员和分组集合，确保两个页面数据一致。 */
  async function refresh(): Promise<void> {
    status.value = "uninitialized";
    await initialize();
  }

  void initialize().catch(() => undefined);
  return { members, groups, status: readonly(status), initialize, refresh };
});
