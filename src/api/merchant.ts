import {
  addMerchant,
  changeMerchant,
  listMerchants,
  readMerchant,
  removeMerchant,
} from "@/mock/organization/merchants";

export interface Merchant {
  id: number;
  merchantName: string;
  expireDate: string;
  contact: string;
  contactWay: string;
  loginName: string;
  loginPassword: string | null;
}
export interface MerchantListQuery {
  keyword?: string;
  sortField?: string;
  ascSort?: boolean;
  pageNo: number;
  pageSize: number;
}
export interface MerchantListResult {
  pageNo: number;
  pageSize: number;
  total: number;
  list: Merchant[];
}
export type MerchantForm = Omit<Merchant, "id" | "loginPassword"> & {
  /** 商户初始密码；新增页面按设计稿不采集，默认密码策略待后端确认。 */
  loginPassword?: string;
};
/** 按查询参数筛选、排序和分页返回本地商户。 */
export async function getMerchantListApi(
  query: MerchantListQuery,
): Promise<MerchantListResult> {
  return listMerchants(query);
}
/** 查询商户详情。 */
export async function getMerchantDetailApi(id: number): Promise<Merchant> {
  return readMerchant(id);
}
/** 创建商户。 */
export async function createMerchantApi(params: MerchantForm): Promise<void> {
  await addMerchant(params);
}
/** 更新商户。 */
export async function updateMerchantApi(
  id: number,
  params: MerchantForm,
): Promise<void> {
  await changeMerchant(id, params);
}
/** 删除商户。 */
export async function deleteMerchantApi(id: number): Promise<void> {
  await removeMerchant(id);
}
