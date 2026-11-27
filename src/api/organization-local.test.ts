import { describe, expect, it } from "vitest";
import {
  createMemberApi,
  createWorkGroupApi,
  deleteWorkGroupApi,
  getMemberListApi,
  getRoleListApi,
  getRolePermissionsApi,
  getWorkGroupDetailApi,
  getWorkGroupListApi,
  updateWorkGroupApi,
} from "@/api/member-management";
import {
  createMerchantApi,
  deleteMerchantApi,
  getMerchantDetailApi,
  getMerchantListApi,
  updateMerchantApi,
} from "@/api/merchant";

describe("UI mock organization", () => {
  it("has multiple pages and derives group and role summaries from members", async () => {
    const first = await getMemberListApi({ pageSize: 10 });
    const second = await getMemberListApi({ pageSize: 10, pageNo: 2 });
    expect(first.total).toBeGreaterThan(10);
    expect(second.list.length).toBeGreaterThan(0);
    expect(first.list.map(({ id }) => id)).not.toContain(second.list[0]?.id);
    const filtered = await getMemberListApi({ pageSize: 100, roleId: 3 });
    expect(filtered.list.length).toBeGreaterThan(0);
    expect(filtered.list.every(({ roleId }) => roleId === 3)).toBe(true);
    expect((await getWorkGroupListApi()).length).toBeGreaterThan(10);
    expect((await getRoleListApi()).length).toBeGreaterThan(10);
    expect((await getRolePermissionsApi(1)).menuTree.length).toBeGreaterThan(0);
  });

  it("keeps group membership consistent across edits and blocks deleting occupied groups", async () => {
    const group = await createWorkGroupApi({ groupName: "验证分组" });
    const member = await createMemberApi({
      loginName: "group-check-member",
      roleId: 3,
      userName: "验证成员",
      workGroupId: group.id,
    });
    expect((await getWorkGroupDetailApi(group.id)).members).toEqual([
      expect.objectContaining({ id: member.id }),
    ]);
    await expect(deleteWorkGroupApi(group.id)).rejects.toThrow();
    await expect(
      updateWorkGroupApi(group.id, { groupName: "改名", memberIds: [999999] }),
    ).rejects.toThrow();
    expect((await getWorkGroupDetailApi(group.id)).groupName).toBe("验证分组");
    await updateWorkGroupApi(group.id, {
      groupName: "验证分组",
      memberIds: [],
    });
    await deleteWorkGroupApi(group.id);
    const result = await getMemberListApi({ keyword: member.loginName });
    expect(result.list[0]?.workGroupId).toBeNull();
  });

  it("reuses the selected merchant and supports paged CRUD and copy isolation", async () => {
    expect((await getMerchantDetailApi(40)).merchantName).toBe("前端验证");
    const first = await getMerchantListApi({ pageNo: 1, pageSize: 10 });
    expect(first.total).toBeGreaterThan(10);
    const input = {
      merchantName: "验证商户",
      expireDate: "2027-11-27",
      contact: "验证联系人",
      contactWay: "13800008888",
      loginName: "merchant-check",
    };
    await createMerchantApi(input);
    const result = await getMerchantListApi({
      keyword: input.loginName,
      pageNo: 1,
      pageSize: 10,
    });
    expect(result.total).toBe(1);
    const merchant = result.list[0]!;
    merchant.merchantName = "未保存";
    expect((await getMerchantDetailApi(merchant.id)).merchantName).toBe(
      input.merchantName,
    );
    await updateMerchantApi(merchant.id, { ...input, merchantName: "已编辑" });
    expect((await getMerchantDetailApi(merchant.id)).merchantName).toBe(
      "已编辑",
    );
    await deleteMerchantApi(merchant.id);
    await expect(getMerchantDetailApi(merchant.id)).rejects.toThrow();
  });
});
