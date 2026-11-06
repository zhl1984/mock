import { getMerchantListApi } from "@/api/merchant";
import { readMockStorage, writeMockStorage } from "@/api/mock-storage";

export interface SwitchableMerchant {
  id: number;
  name: string;
  contact: string;
  contactWay: string;
}
export interface DisplayMerchant {
  id: number | null;
  name: string;
}
const STORAGE_KEY = "merchant-switch-design-v1";

/** 仅接受有效展示身份；不把UI选择作为服务端租户授权。 */
function isDisplayMerchant(value: unknown): value is DisplayMerchant {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<DisplayMerchant>;
  return (
    (item.id === null || (Number.isInteger(item.id) && Number(item.id) > 0)) &&
    typeof item.name === "string" &&
    item.name.trim().length > 0
  );
}

/** 获取商户管理真实列表并转换为展示字段，不向顶栏传递账号密码。 */
export async function getSwitchableMerchants(): Promise<SwitchableMerchant[]> {
  const result = await getMerchantListApi({ pageNo: 1, pageSize: 10000 });
  return result.list.map((item) => ({
    id: item.id,
    name: item.merchantName,
    contact: item.contact ?? "",
    contactWay: item.contactWay ?? "",
  }));
}

/** 读取当前展示商户；缺少样例时由界面显示默认“测试商户”。 */
export async function getDisplayMerchant(): Promise<DisplayMerchant | null> {
  return readMockStorage(STORAGE_KEY, isDisplayMerchant);
}

/** 仅保存UI设计选择，等待落盘完成后返回；真实会话切换待后端接入。 */
export async function switchDisplayMerchant(
  merchant: SwitchableMerchant,
): Promise<DisplayMerchant> {
  const current = { id: merchant.id, name: merchant.name };
  await writeMockStorage(STORAGE_KEY, current);
  return current;
}
