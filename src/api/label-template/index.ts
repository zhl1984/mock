import { i18n } from "@/locales";
import {
  fromTemplateDetailDto,
  parseTemplateDetailDto,
  toTemplateSaveDto,
  TemplateContractError,
} from "./codec";
import type {
  TemplateCreateDto,
  TemplateListItemDto,
  TemplateMockRequest,
  TemplatePageDto,
} from "./dto";
import type {
  LabelTemplateDetail,
  SaveLabelTemplateInput,
  TemplateModelLabel,
  TemplateTool,
} from "@/types/label-template";

/** 页面使用的具体类型，来源与项目类型选择器保持一致。 */
export interface LabelTemplateType {
  id: string;
  name: string;
  description: string;
  typeCode?: string;
  disabled?: boolean;
}
/** 分类仅组织候选，不作为服务端查询参数。 */
export interface LabelTemplateTypeGroup {
  id: string;
  name: string;
  types: LabelTemplateType[];
}
/** 列表保留业务原始字段，格式化展示交给页面。 */
export interface LabelTemplateRecord {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  typeId: string;
  typeName: string;
  modelMatched: boolean;
  creatorName: string;
  description: string;
}
export interface LabelTemplateQuery {
  keyword: string;
  /** 本地适配多选分类；未传或空数组表示全部，不发送未定义 query。 */
  categoryIds?: string[];
  modelMatched?: boolean;
  pageNo: number;
  pageSize: number;
}
export interface LabelTemplatePage {
  list: LabelTemplateRecord[];
  total: number;
}
/** 下拉候选使用的精简模板模型，仅保留选择所需字段。 */
export interface LabelTemplateOption {
  id: string;
  name: string;
}
export interface CreateLabelTemplateInput {
  name: string;
  typeId: string;
  description: string;
}

/** 拷贝不是事务：主记录创建后失败必须让用户知道已有的模板 ID。 */
export class LabelTemplateCopyError extends Error {
  constructor(
    public templateId: string,
    message: string,
  ) {
    super(
      i18n.global.t("labelTemplate.errors.copyIncomplete", {
        id: templateId,
        message,
      }),
    );
    this.name = "LabelTemplateCopyError";
  }
}

/** 写入已成功，只有指定版本回读失败；调用方不得自动重试保存。 */
export class LabelTemplateSavedReadError extends Error {
  constructor(
    public templateId: string,
    public versionId: number,
    message: string,
  ) {
    super(
      i18n.global.t("labelTemplate.errors.savedReadFailed", {
        id: templateId,
        versionId,
        message,
      }),
    );
    this.name = "LabelTemplateSavedReadError";
  }
}

/** 防止样例或未授权真实请求进入生产；候选和传输均经此门禁。 */
function requireDevelopment(): void {
  if (!import.meta.env.DEV)
    throw new Error(i18n.global.t("labelTemplate.errors.apiPending"));
}

/** 开发候选先加载共享项目类型，工具及模型仍保留局部 mock。 */
async function candidates() {
  if (import.meta.env.DEV) {
    const module = await import("./candidates");
    await module.loadTypes();
    return module;
  }
  throw new Error(i18n.global.t("labelTemplate.errors.apiPending"));
}

/** 未知返回值先检查对象形状，不能直接解构业务 data。 */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 服务端实体及版本 ID 必须是正安全整数。 */
function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** 非法业务响应不能以空数据伪装为成功。 */
function invalidResponse(): Error {
  return new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
}

/** 优先业务包消息，再外层消息；兼容未来 HTTP 包装但不假设状态码代表成功。 */
function responseMessage(value: unknown): string | undefined {
  if (!isObject(value)) return undefined;
  if (
    isObject(value.data) &&
    typeof value.data.message === "string" &&
    value.data.message
  )
    return value.data.message;
  return typeof value.message === "string" && value.message
    ? value.message
    : undefined;
}

/**
 * 请求只发文档字段，统一校验业务码；失败保留后端信息供页面展示。
 * 当前没有真实传输：接入时在这里替换，并显式配置 redirectOnNotFound: false。
 * 生产门禁先于错误转换，确保待接入提示不会被包装成普通请求失败。
 */
async function request(input: TemplateMockRequest): Promise<unknown> {
  requireDevelopment();
  let response: unknown;
  try {
    // 显式编译期分支确保生产构建删除动态导入，不能仅依赖函数门禁。
    if (import.meta.env.DEV) {
      const { requestLabelTemplateMock } = await import("./contract-mock");
      response = await requestLabelTemplateMock(input);
    }
  } catch (error) {
    const message = isObject(error)
      ? (responseMessage(error.response) ?? responseMessage(error))
      : undefined;
    throw new Error(
      message ?? i18n.global.t("labelTemplate.errors.requestFailed"),
    );
  }
  // 开发传输直接返回业务包，未来 HTTP 层可返回带 data 的外层包装。
  const body =
    isObject(response) && "code" in response
      ? response
      : isObject(response)
        ? response.data
        : undefined;
  if (!isObject(body)) throw invalidResponse();
  if (body.code !== "0" && body.code !== 0)
    throw new Error(
      responseMessage(response) ??
        i18n.global.t("labelTemplate.errors.requestFailed"),
    );
  if (body.data === undefined || body.data === null) throw invalidResponse();
  return body.data;
}

/** 字符串是页面 ID 的稳定表示，传输转换为数字路径，不截断或补造值。 */
function numericId(value: string): number {
  const parsed = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!isId(parsed))
    throw new Error(i18n.global.t("labelTemplate.errors.notFound"));
  return parsed;
}

/**
 * 接口列表结构校验包括每条记录；缺少可选类型时保留为空，不编造名称。
 * total 必须是非负整数，不能让异常计数继续驱动拉取全量分页。
 * 空数组是合法空状态，null 列表则属于响应错误，不能混为一谈。
 */
function parsePage(value: unknown): TemplatePageDto {
  if (
    !isObject(value) ||
    !isId(value.pageNo) ||
    !isId(value.pageSize) ||
    typeof value.total !== "number" ||
    !Number.isSafeInteger(value.total) ||
    value.total < 0 ||
    !Array.isArray(value.list)
  )
    throw invalidResponse();
  for (const item of value.list) {
    if (
      !isObject(item) ||
      !isId(item.id) ||
      typeof item.templateName !== "string" ||
      typeof item.creatorName !== "string" ||
      ![0, 1].includes(Number(item.modelMatchEnabled)) ||
      typeof item.modelMatchEnabled !== "number" ||
      !(item.description === null || typeof item.description === "string") ||
      !(item.dataTypeId == null || isId(item.dataTypeId)) ||
      !(item.dataTypeName == null || typeof item.dataTypeName === "string")
    )
      throw invalidResponse();
  }
  return value as unknown as TemplatePageDto;
}

/** 分类由共享项目类型候选映射，类型名称始终以接口返回为准。 */
function toRecord(
  dto: TemplateListItemDto,
  groups: LabelTemplateTypeGroup[],
): LabelTemplateRecord {
  const typeId = dto.dataTypeId == null ? "" : String(dto.dataTypeId);
  const group = groups.find((group) =>
    group.types.some((type) => type.id === typeId),
  );
  return {
    id: String(dto.id),
    name: dto.templateName,
    typeId,
    typeName: dto.dataTypeName ?? "",
    categoryId: group?.id ?? "",
    categoryName: group?.name ?? "",
    modelMatched: dto.modelMatchEnabled === 1,
    creatorName: dto.creatorName,
    description: dto.description ?? "",
  };
}

/**
 * 详情协议不含创建人；新增使用登录人上下文，读取既有记录不编造创建人。
 * 保存回读必须同时匹配模板与版本，防止陈旧响应覆盖刚提交的草稿。
 * 分类是候选提供的页面信息，不写回 DTO 或 JSON 协议。
 */
async function readDetail(
  id: number,
  versionId?: number,
): Promise<LabelTemplateDetail> {
  const value = await request({
    method: "GET",
    path: `/label-templates/${id}`,
    ...(versionId === undefined ? {} : { params: { versionId } }),
  });
  let dto;
  try {
    dto = parseTemplateDetailDto(value);
  } catch {
    throw invalidResponse();
  }
  if (dto.id !== id || (versionId !== undefined && dto.versionId !== versionId))
    throw invalidResponse();
  const detail = fromTemplateDetailDto(dto);
  const group = (await candidates())
    .getTypes()
    .find((group) => group.types.some((type) => type.id === detail.typeId));
  return {
    ...detail,
    categoryId: group?.id ?? "",
    categoryName: group?.name ?? "",
  };
}

/** 读取公共选择器的共享缓存并适配列表分类；这是本地适配入口，不对应模板后端接口。 */
export async function getLabelTemplateTypesApi(): Promise<
  LabelTemplateTypeGroup[]
> {
  return (await candidates()).getTypes();
}
/** 获取工具候选；数字 ID 保持页面使用的字符串形式。 */
export async function getLabelTemplateToolsApi(
  typeId: string,
): Promise<TemplateTool[]> {
  return (await candidates()).getTools(typeId);
}
/** 获取模型候选，禁止猜测文档外的请求地址。 */
export async function getLabelTemplateModelLabelsApi(
  typeId: string,
): Promise<TemplateModelLabel[]> {
  return (await candidates()).getModelLabels(typeId);
}

/**
 * 查询只发送页码、页大小与名称关键词；本地筛选读取完整分页后再筛选。
 * 此适配仅保障现有开发预览筛选，不意味着正式接口支持客户端全量抓取。
 * 后端提供筛选字段后替换此处，不让页面承担协议参数转换。
 */
export async function getLabelTemplateListApi(
  query: LabelTemplateQuery,
): Promise<LabelTemplatePage> {
  requireDevelopment();
  if (!isId(query.pageNo) || !isId(query.pageSize) || query.pageSize > 100)
    throw new Error(i18n.global.t("labelTemplate.errors.invalidPagination"));
  const groups = (await candidates()).getTypes();
  const localFilter =
    Boolean(query.categoryIds?.length) || query.modelMatched !== undefined;
  const pageSize = localFilter ? 100 : query.pageSize;
  /** 显式白名单构建 query，不透传页面筛选状态。 */
  const loadPage = async (pageNo: number) => {
    const page = parsePage(
      await request({
        method: "GET",
        path: "/label-templates",
        params: { pageNo, pageSize, keyword: query.keyword.trim() },
      }),
    );
    if (page.pageNo !== pageNo || page.pageSize !== pageSize)
      throw invalidResponse();
    return page;
  };
  const first = await loadPage(localFilter ? 1 : query.pageNo);
  if (!localFilter)
    return {
      list: first.list.map((item) => toRecord(item, groups)),
      total: first.total,
    };
  const all = [...first.list];
  // 固定本次读取的总页数，异常空页直接失败，避免无限抓取或静默展示不完整结果。
  for (let pageNo = 2; pageNo <= Math.ceil(first.total / pageSize); pageNo++) {
    const page = await loadPage(pageNo);
    if (!page.list.length) throw invalidResponse();
    all.push(...page.list);
  }
  if (all.length !== first.total) throw invalidResponse();
  const filtered = all
    .map((item) => toRecord(item, groups))
    .filter(
      (item) =>
        (!query.categoryIds?.length ||
          query.categoryIds.includes(item.categoryId)) &&
        (query.modelMatched === undefined ||
          item.modelMatched === query.modelMatched),
    );
  const offset = (query.pageNo - 1) * query.pageSize;
  return {
    list: filtered.slice(offset, offset + query.pageSize),
    total: filtered.length,
  };
}

/**
 * 获取全量标签模板下拉候选（仅 id 与名称），供新建项目等表单选择使用。
 * 列表接口单页上限 100，此处按分页循环拉全；候选接口定义后由正式实现替换。
 * 异常空页（total 未取满却无数据）直接失败，避免无限抓取或静默截断候选。
 */
export async function getLabelTemplateOptionsApi(): Promise<
  LabelTemplateOption[]
> {
  const pageSize = 100;
  const records: LabelTemplateRecord[] = [];
  let pageNo = 1;
  for (;;) {
    const page = await getLabelTemplateListApi({
      keyword: "",
      pageNo,
      pageSize,
    });
    records.push(...page.list);
    // 已取满 total 时结束；仍有缺口但本页为空说明响应异常。
    if (records.length >= page.total) break;
    if (!page.list.length) throw invalidResponse();
    pageNo += 1;
  }
  return records.map((item) => ({ id: item.id, name: item.name }));
}

/** 默认获取最新详情；指定版本回读由保存流程内部负责。 */
export async function getLabelTemplateDetailApi(
  id: string,
): Promise<LabelTemplateDetail> {
  requireDevelopment();
  return readDetail(numericId(id));
}

/**
 * PUT 成功后仅 GET 返回的版本；回读失败也不重试 PUT，以免生成额外版本。
 * codec 负责标签字段白名单，外层额外的类型和描述不会进入保存请求。
 * 写成功、读失败与写失败明确区分，调用方仍保留原草稿供用户恢复。
 */
export async function saveLabelTemplateApi(
  id: string,
  input: SaveLabelTemplateInput,
): Promise<LabelTemplateDetail> {
  requireDevelopment();
  const templateId = numericId(id);
  let data;
  try {
    data = toTemplateSaveDto(input);
  } catch (error) {
    if (error instanceof TemplateContractError)
      throw new Error(
        i18n.global.t(`labelTemplate.editor.jsonErrors.${error.kind}`, {
          path: error.path,
        }),
      );
    throw error;
  }
  const result = await request({
    method: "PUT",
    path: `/label-templates/${templateId}`,
    data,
  });
  if (
    !isObject(result) ||
    result.templateId !== templateId ||
    !isId(result.versionId)
  )
    throw invalidResponse();
  try {
    return await readDetail(templateId, result.versionId);
  } catch (error) {
    throw new LabelTemplateSavedReadError(
      String(templateId),
      result.versionId,
      error instanceof Error
        ? error.message
        : i18n.global.t("labelTemplate.errors.requestFailed"),
    );
  }
}

/** 新建只提交主记录白名单，创建人仅作为开发传输上下文，不混入正式 DTO。 */
async function createRecord(
  input: CreateLabelTemplateInput,
  creatorName: string,
): Promise<number> {
  if (!creatorName.trim())
    throw new Error(i18n.global.t("labelTemplate.errors.creatorRequired"));
  const data: TemplateCreateDto = {
    templateName: input.name.trim(),
    dataTypeId: numericId(input.typeId),
    description: input.description,
  };
  const result = await request({
    method: "POST",
    path: "/label-templates",
    data,
    creatorName,
  });
  if (!isObject(result) || !isId(result.templateId)) throw invalidResponse();
  return result.templateId;
}

/** POST 后查询主记录详情；无标签的新模板保持无版本，不自动生成空版本。 */
export async function createLabelTemplateApi(
  input: CreateLabelTemplateInput,
  creatorName: string,
): Promise<LabelTemplateRecord> {
  requireDevelopment();
  const id = await createRecord(input, creatorName);
  return { ...(await readDetail(id)), creatorName };
}

/**
 * 复制采用 GET→名称查重→POST→可选 PUT；失败显式暴露已创建模板 ID。
 * 不自动删除部分创建的模板，也不自动重试写入，避免掩盖非事务边界。
 * 空模板只复制主记录；提交空 labels 会违反接口保存规则。
 */
export async function copyLabelTemplateApi(
  id: string,
  creatorName: string,
): Promise<LabelTemplateRecord> {
  const source = await getLabelTemplateDetailApi(id);
  const name = await copyName(source.name);
  const createdId = await createRecord(
    { name, typeId: source.typeId, description: source.description },
    creatorName,
  );
  try {
    const copied =
      source.labels.length || source.globalLabels.length
        ? await saveLabelTemplateApi(String(createdId), { ...source, name })
        : await readDetail(createdId);
    return { ...copied, creatorName };
  } catch (error) {
    throw new LabelTemplateCopyError(
      String(createdId),
      error instanceof Error
        ? error.message
        : i18n.global.t("labelTemplate.errors.requestFailed"),
    );
  }
}

/** 复制前读取现有名称，保留 50 字限制内的副本编号；并发重名仍由后端拒绝。 */
async function copyName(sourceName: string): Promise<string> {
  const names = new Set<string>();
  let pageNo = 1;
  let totalPages = 1;
  do {
    const page = await getLabelTemplateListApi({
      keyword: "",
      pageNo,
      pageSize: 100,
    });
    page.list.forEach((item) => names.add(item.name));
    totalPages = Math.ceil(page.total / 100);
    pageNo++;
  } while (pageNo <= totalPages);
  const suffix = i18n.global.t("labelTemplate.copySuffix");
  let index = 1;
  let name: string;
  do {
    const numberedSuffix = `${suffix}${index === 1 ? "" : index}`;
    name = `${sourceName.slice(0, 50 - numberedSuffix.length)}${numberedSuffix}`;
    index++;
  } while (names.has(name));
  return name;
}

/** DELETE 必须明确返回 true；引用锁定等失败保留后端业务提示。 */
export async function deleteLabelTemplateApi(id: string): Promise<void> {
  requireDevelopment();
  if (
    (await request({
      method: "DELETE",
      path: `/label-templates/${numericId(id)}`,
    })) !== true
  )
    throw invalidResponse();
}
