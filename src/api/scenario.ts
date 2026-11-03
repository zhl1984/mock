import http from "@/api/http";
import { message } from "ant-design-vue";
import { i18n } from "@/locales";

/** 跨页面共享的业务场景，不携带页面统计占位或协议字段。 */
export interface Scenario {
  id: number;
  name: string;
  description: string;
  createdAt: string;
}
/** 提交模型不接受统计字段，避免页面展示内容进入请求。 */
export interface ScenarioInput {
  name: string;
  description: string;
}
/** 页码在业务层使用数字，由此层转换为后端 pageNo。 */
export interface ScenarioListQuery {
  page?: number;
  pageSize?: number;
}
/** 分页结构仅用于加载缓存，页面分页由全量 list 在本地执行。 */
export interface ScenarioPage {
  page: number;
  pageSize: number;
  total: number;
  list: Scenario[];
}
/** 后端 DTO 与业务模型保持独立，所有转换留在 API 边界。 */
interface ScenarioDto {
  id: number;
  sceneName: string;
  description: string | null;
  createdAt: string;
}
interface ScenarioPageDto {
  pageNo: number;
  pageSize: number;
  total: number;
  list: ScenarioDto[] | null;
}
/** 成功码允许字符串和数字零，data 仍可能为空。 */
interface ScenarioResponse<T> {
  code: string | number;
  message?: string;
  data: T | null;
}

/** 检查业务码，不以 HTTP fulfilled 代表业务成功。 */
function unwrap<T>(
  response: { data: ScenarioResponse<T>; message?: string },
  fallback: string,
): T | null {
  if (String(response?.data?.code) !== "0") {
    const errorMessage =
      response?.data?.message || response?.message || fallback;
    message.error(errorMessage);
    throw new Error(errorMessage);
  }
  return response.data.data;
}

/** 严格校验必需字段，避免把非法数据保存到全局缓存。 */
function toScenario(dto: ScenarioDto): Scenario {
  if (
    !dto ||
    !Number.isInteger(dto.id) ||
    typeof dto.sceneName !== "string" ||
    typeof dto.createdAt !== "string" ||
    (dto.description != null && typeof dto.description !== "string")
  ) {
    throw new Error(i18n.global.t("scenarioConfig.feedback.invalidData"));
  }
  return {
    id: dto.id,
    name: dto.sceneName,
    description: dto.description ?? "",
    createdAt: dto.createdAt,
  };
}

/**
 * 查询指定分页并将后端 DTO 转换为业务列表；空列表安全兜底。
 * @param query 数字页码和页大小，默认第一页 1000 条。
 * @returns 原始业务模型集合，不注入页面展示字段。
 * 仅列表缺失按空集合处理；非法列表或条目必须拒绝缓存。
 */
export async function getScenarioListApi(
  query: ScenarioListQuery = {},
): Promise<ScenarioPage> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 1000;
  const response = await http.get<ScenarioResponse<ScenarioPageDto>>(
    "/business-scenes",
    {
      params: { pageNo: page, pageSize },
      redirectOnNotFound: false,
    },
  );
  const data = unwrap(
    response,
    i18n.global.t("scenarioConfig.feedback.loadFailed"),
  );
  // 空数据是有效空集合，非数组响应则必须暴露契约错误。
  if (data?.list != null && !Array.isArray(data.list)) {
    throw new Error(i18n.global.t("scenarioConfig.feedback.invalidData"));
  }
  return {
    page: data?.pageNo ?? page,
    pageSize: data?.pageSize ?? pageSize,
    total: data?.total ?? 0,
    list: (data?.list ?? []).map(toScenario),
  };
}

/** 创建场景：清理名称与描述首尾空白，返回新建业务模型。 */
export async function createScenarioApi(
  input: ScenarioInput,
): Promise<Scenario> {
  const name = input.name.trim();
  // API 边界同样拒绝空白名称，防止其他调用方绕过表单校验。
  if (!name) throw new Error(i18n.global.t("scenarioConfig.form.nameRequired"));
  const response = await http.post<ScenarioResponse<ScenarioDto>>(
    "/business-scenes",
    {
      sceneName: name,
      description: input.description.trim(),
    },
    { redirectOnNotFound: false },
  );
  const data = unwrap(
    response,
    i18n.global.t("scenarioConfig.feedback.saveFailed"),
  );
  if (!data)
    throw new Error(i18n.global.t("scenarioConfig.feedback.invalidData"));
  return toScenario(data);
}

/** 删除指定场景；业务成功时 data 按协议可以为 null。 */
export async function deleteScenarioApi(id: number): Promise<void> {
  const response = await http.delete<ScenarioResponse<null>>(
    `/business-scenes/${id}`,
    { redirectOnNotFound: false },
  );
  unwrap(response, i18n.global.t("scenarioConfig.feedback.deleteFailed"));
}
