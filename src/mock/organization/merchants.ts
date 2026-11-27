import type {
  Merchant,
  MerchantForm,
  MerchantListQuery,
  MerchantListResult,
} from "@/api/merchant";
import { i18n } from "@/locales";
import { cloneDeep } from "@/utils/lodash";
import displayMerchant from "@/mock/fixtures/merchant-switch-design-v1.json";

const industries = [
  "智驾",
  "医学",
  "具身",
  "城市",
  "遥感",
  "工业",
  "物流",
  "教育",
];
let nextMerchantId = 100;
const merchants: Merchant[] = [
  {
    id: displayMerchant.id,
    merchantName: displayMerchant.name,
    expireDate: "2027-12-31",
    contact: "周敏",
    contactWay: "13800000040",
    loginName: "frontend-demo",
    loginPassword: null,
  },
  ...Array.from(
    { length: 24 },
    (_, index): Merchant => ({
      id: index + 41,
      merchantName: `${industries[index % industries.length]}数据${Math.floor(index / industries.length) + 1}中心`,
      expireDate: `${index % 4 === 0 ? 2025 : 2027}-${String((index % 12) + 1).padStart(2, "0")}-20`,
      contact: ["孟晓", "钟洁", "许安", "罗航"][index % 4]!,
      contactWay: `1380000${String(index + 100).padStart(4, "0")}`,
      loginName: `merchant-${index + 1}`,
      loginPassword: null,
    }),
  ),
];

const sortableFields = {
  id: (row: Merchant) => row.id,
  merchantName: (row: Merchant) => row.merchantName,
  expireDate: (row: Merchant) => row.expireDate,
  contact: (row: Merchant) => row.contact,
  contactWay: (row: Merchant) => row.contactWay,
  loginName: (row: Merchant) => row.loginName,
};

/** 按关键词过滤模拟商户，排序后返回独立分页副本。 */
export function listMerchants(query: MerchantListQuery): MerchantListResult {
  const keyword = query.keyword?.trim().toLowerCase() ?? "";
  const rows = merchants.filter((row) =>
    [row.merchantName, row.loginName, row.contact, row.contactWay].some(
      (value) => value.toLowerCase().includes(keyword),
    ),
  );
  const field = query.sortField;
  if (field && Object.prototype.hasOwnProperty.call(sortableFields, field)) {
    const readField = sortableFields[field as keyof typeof sortableFields];
    const direction = query.ascSort === false ? -1 : 1;
    rows.sort(
      (a, b) =>
        direction *
        String(readField(a)).localeCompare(String(readField(b)), "zh-CN", {
          numeric: true,
        }),
    );
  }
  const pageNo = Math.max(1, Math.trunc(query.pageNo) || 1);
  const pageSize = Math.max(1, Math.trunc(query.pageSize) || 10);
  return {
    pageNo,
    pageSize,
    total: rows.length,
    list: cloneDeep(rows.slice((pageNo - 1) * pageSize, pageNo * pageSize)),
  };
}

/** 确认商户存在后定位其会话记录。 */
function findMerchant(id: number): Merchant {
  const row = merchants.find((item) => item.id === id);
  if (!row)
    throw new Error(i18n.global.t("merchantManagement.feedback.detailFailed"));
  return row;
}

/** 查询表单所需商户详情，输入草稿与共享状态隔离。 */
export function readMerchant(id: number): Merchant {
  return cloneDeep(findMerchant(id));
}

/** 创建或更新前验证登录名唯一，编辑时排除自身。 */
function validateMerchant(params: MerchantForm, id?: number): void {
  if (
    !params.merchantName.trim() ||
    !params.loginName.trim() ||
    merchants.some(
      (row) =>
        row.id !== id &&
        row.loginName.toLowerCase() === params.loginName.trim().toLowerCase(),
    )
  ) {
    throw new Error(i18n.global.t("merchantManagement.feedback.saveFailed"));
  }
}

/** 向选项、列表和详情共同使用的集合新增商户。 */
export function addMerchant(params: MerchantForm): void {
  validateMerchant(params);
  merchants.unshift({
    ...params,
    id: nextMerchantId++,
    loginPassword: params.loginPassword ?? null,
  });
}

/** 更新商户时保留表单未提交的密码字段。 */
export function changeMerchant(id: number, params: MerchantForm): void {
  const row = findMerchant(id);
  validateMerchant(params, id);
  Object.assign(row, {
    ...params,
    loginPassword: params.loginPassword ?? row.loginPassword,
  });
}

/** 移除指定商户，使商户选择器和列表同步。 */
export function removeMerchant(id: number): void {
  const row = findMerchant(id);
  merchants.splice(merchants.indexOf(row), 1);
}
