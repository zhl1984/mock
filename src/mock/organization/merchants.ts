import type {
  Merchant,
  MerchantForm,
  MerchantListQuery,
  MerchantListResult,
} from "@/api/merchant";
import { i18n } from "@/locales";
import { cloneDeep } from "@/utils/lodash";
import displayMerchant from "@/mock/fixtures/merchant-switch-design-v1.json";
import { createLocalSnapshot } from "@/mock/shared/local-snapshot";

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

interface MerchantSnapshot {
  rows: Merchant[];
  nextId: number;
}

/** 校验保存的商户与编号，避免损坏文件被后续操作覆盖。 */
function isMerchantSnapshot(value: unknown): value is MerchantSnapshot {
  const state = value as Partial<MerchantSnapshot> | null;
  return (
    Array.isArray(state?.rows) &&
    typeof state.nextId === "number" &&
    Number.isSafeInteger(state.nextId) &&
    state.rows.every(
      (row) =>
        row &&
        Number.isSafeInteger(row.id) &&
        [
          "merchantName",
          "loginName",
          "expireDate",
          "contact",
          "contactWay",
        ].every((key) => typeof row[key as keyof Merchant] === "string"),
    ) &&
    state.nextId > Math.max(99, ...state.rows.map(({ id }) => id))
  );
}

const directory = createLocalSnapshot(
  "organization-merchants-v1",
  { rows: merchants, nextId: 100 },
  isMerchantSnapshot,
);

const sortableFields = {
  id: (row: Merchant) => row.id,
  merchantName: (row: Merchant) => row.merchantName,
  expireDate: (row: Merchant) => row.expireDate,
  contact: (row: Merchant) => row.contact,
  contactWay: (row: Merchant) => row.contactWay,
  loginName: (row: Merchant) => row.loginName,
};

/** 按关键词过滤模拟商户，排序后返回独立分页副本。 */
export async function listMerchants(
  query: MerchantListQuery,
): Promise<MerchantListResult> {
  const keyword = query.keyword?.trim().toLowerCase() ?? "";
  const rows = (await directory.read()).rows.filter((row) =>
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
function findMerchant(rows: Merchant[], id: number): Merchant {
  const row = rows.find((item) => item.id === id);
  if (!row)
    throw new Error(i18n.global.t("merchantManagement.feedback.detailFailed"));
  return row;
}

/** 查询表单所需商户详情，输入草稿与共享状态隔离。 */
export async function readMerchant(id: number): Promise<Merchant> {
  return findMerchant((await directory.read()).rows, id);
}

/** 创建或更新前验证登录名唯一，编辑时排除自身。 */
function validateMerchant(
  rows: Merchant[],
  params: MerchantForm,
  id?: number,
): void {
  if (
    !params.merchantName.trim() ||
    !params.loginName.trim() ||
    rows.some(
      (row) =>
        row.id !== id &&
        row.loginName.toLowerCase() === params.loginName.trim().toLowerCase(),
    )
  ) {
    throw new Error(i18n.global.t("merchantManagement.feedback.saveFailed"));
  }
}

/** 向选项、列表和详情共同使用的集合新增商户。 */
export function addMerchant(params: MerchantForm): Promise<void> {
  return directory.update((state) => {
    validateMerchant(state.rows, params);
    state.rows.unshift({
      ...params,
      id: state.nextId++,
      loginPassword: null,
    });
  });
}

/** 更新商户资料；项目文件不保存表单中的密码。 */
export function changeMerchant(
  id: number,
  params: MerchantForm,
): Promise<void> {
  return directory.update(({ rows }) => {
    const row = findMerchant(rows, id);
    validateMerchant(rows, params, id);
    Object.assign(row, { ...params, loginPassword: null });
  });
}

/** 移除指定商户，使商户选择器和列表同步。 */
export function removeMerchant(id: number): Promise<void> {
  return directory.update(({ rows }) => {
    const row = findMerchant(rows, id);
    rows.splice(rows.indexOf(row), 1);
  });
}
