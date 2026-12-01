import http from "@/api/http";
import { i18n } from "@/locales";
import {
  fromTemplateDetailDto,
  toTemplateSaveDto,
  TemplateContractError,
} from "./codec";
import type {
  TemplateCreateDto,
  TemplateDetailDto,
  TemplateListItemDto,
  TemplateRequest,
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
  /** 仅列表提供可修改状态；详情不补造此字段，写操作仍由后端校验。 */
  modifiable?: boolean;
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
/** 下拉候选使用的精简模板模型，保留模板所属的数据类型以供项目类型过滤。 */
export interface LabelTemplateOption {
  id: string;
  name: string;
  dataTypeId: string;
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

/** 请求只发契约字段，通过统一 HTTP 封装携带会话并处理网络错误。 */
async function request(input: TemplateRequest): Promise<unknown> {
  let response: unknown;
  try {
    response = await http.request({
      method: input.method,
      url: input.path,
      ...(input.params ? { params: input.params } : {}),
      ...(input.data === undefined ? {} : { data: input.data }),
      redirectOnNotFound: false,
      // 页面统一用 message.error 反馈失败，避免公共拦截器另弹错误对话框。
      skipError: true,
    });
  } catch (error) {
    const message = isObject(error)
      ? (responseMessage(error.response) ?? responseMessage(error))
      : undefined;
    throw new Error(
      message ?? i18n.global.t("labelTemplate.errors.requestFailed"),
    );
  }
  // HTTP 响应与业务包分层校验，HTTP 200/400 都不能代替业务成功码。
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
  // 实际删除接口成功返回 null；其他接口仍要求业务数据，不能放宽详情/保存校验。
  if (
    body.data === undefined ||
    (body.data === null && input.method !== "DELETE")
  )
    throw invalidResponse();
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
      !(
        item.modifiable === undefined || typeof item.modifiable === "boolean"
      ) ||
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
    modifiable: dto.modifiable,
    typeId,
    typeName: dto.dataTypeName ?? "",
    categoryId: group?.id ?? "",
    categoryName: group?.name ?? dto.dataTypeName ?? "",
    modelMatched: dto.modelMatchEnabled === 1,
    creatorName: dto.creatorName,
    description: dto.description ?? "",
  };
}

/**
 * 详情协议不含创建人，读取记录不编造创建人。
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
  // 只保护页面必需的标识及标签集合，不用 JSON 输入规则拒绝空展示字段或响应扩展。
  if (
    !isObject(value) ||
    !isId(value.id) ||
    !isId(value.dataTypeId) ||
    // 编码缺失或 null 仍可打开；数字等其他类型不能当成场景编码继续使用。
    !(value.dataTypeCode == null || typeof value.dataTypeCode === "string") ||
    !Array.isArray(value.labels)
  )
    throw invalidResponse();
  const dto = value as unknown as TemplateDetailDto;
  if (dto.id !== id || (versionId !== undefined && dto.versionId !== versionId))
    throw invalidResponse();
  const detail = fromTemplateDetailDto(dto);
  // 分类仅补充展示；公共类型未加载或加载失败不能阻断详情、复制及保存回读。
  const group = (await import("./candidates"))
    .getTypes()
    .find((group) => group.types.some((type) => type.id === detail.typeId));
  return {
    ...detail,
    categoryId: group?.id ?? "",
    categoryName: group?.name ?? detail.typeName,
  };
}

/** 读取公共选择器的共享缓存并适配列表分类；这是本地适配入口，不对应模板后端接口。 */
export async function getLabelTemplateTypesApi(): Promise<
  LabelTemplateTypeGroup[]
> {
  const module = await import("./candidates");
  await module.loadTypes();
  return module.getTypes();
}
/** 按模板 dataTypeId 查询设计器工具；本模块约定两者 ID 相同。 */
export async function getLabelTemplateToolsApi(
  typeId: string,
): Promise<TemplateTool[]> {
  const value = await request({
    method: "GET",
    path: `/annotation-designers/${numericId(typeId)}`,
  });
  const { parseTools } = await import("./candidates");
  return parseTools(value);
}
/** 查询设计器下的有效模型标签，保留跨模型同名标签及其来源。 */
export async function getLabelTemplateModelLabelsApi(
  typeId: string,
): Promise<TemplateModelLabel[]> {
  const value = await request({
    method: "GET",
    path: "/model-labels",
    params: { designerId: numericId(typeId) },
  });
  const { parseModelLabels } = await import("./candidates");
  return parseModelLabels(value);
}

/**
 * 查询只发送页码、页大小与名称关键词；本地筛选读取完整分页后再筛选。
 * 契约尚无类型/匹配筛选字段，暂按完整分页本地筛选，数据量大时需改服务端筛选。
 * 后端提供筛选字段后替换此处，不让页面承担协议参数转换。
 */
export async function getLabelTemplateListApi(
  query: LabelTemplateQuery,
): Promise<LabelTemplatePage> {
  if (!isId(query.pageNo) || !isId(query.pageSize) || query.pageSize > 100)
    throw new Error(i18n.global.t("labelTemplate.errors.invalidPagination"));
  // 仅分类筛选需要完整候选；普通查询与模型匹配筛选只读取已有缓存。
  const groups = query.categoryIds?.length
    ? await getLabelTemplateTypesApi()
    : (await import("./candidates")).getTypes();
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
 * 获取全量标签模板候选，保留 ID、名称与数据类型 ID。
 * 列表接口单页上限 100，此处按分页循环拉全。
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
  return records.map((item) => ({
    id: item.id,
    name: item.name,
    dataTypeId: item.typeId,
  }));
}

/** 默认获取最新详情；指定版本回读由保存流程内部负责。 */
export async function getLabelTemplateDetailApi(
  id: string,
): Promise<LabelTemplateDetail> {
  return readDetail(numericId(id));
}

/** 保存配置并返回新版本标识；编辑页回读与复制写入共用此请求，不混入详情查询。 */
async function saveRecord(
  id: string,
  input: SaveLabelTemplateInput,
): Promise<{ templateId: number; versionId: number }> {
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
  return { templateId, versionId: result.versionId };
}

/** 编辑保存后回读新版本更新草稿；回读失败单独报告已保存，不能重复 PUT。 */
export async function saveLabelTemplateApi(
  id: string,
  input: SaveLabelTemplateInput,
): Promise<LabelTemplateDetail> {
  const result = await saveRecord(id, input);
  try {
    return await readDetail(result.templateId, result.versionId);
  } catch (error) {
    throw new LabelTemplateSavedReadError(
      String(result.templateId),
      result.versionId,
      error instanceof Error
        ? error.message
        : i18n.global.t("labelTemplate.errors.requestFailed"),
    );
  }
}

/** 新建只提交主记录白名单，创建人由后端登录上下文确定。 */
async function createRecord(input: CreateLabelTemplateInput): Promise<number> {
  const data: TemplateCreateDto = {
    templateName: input.name.trim(),
    dataTypeId: numericId(input.typeId),
    description: input.description,
  };
  const result = await request({
    method: "POST",
    path: "/label-templates",
    data,
  });
  if (!isObject(result) || !isId(result.templateId)) throw invalidResponse();
  return result.templateId;
}

/** 创建仅提交主记录并返回 ID，不追加详情读取，避免将已成功的写入误报为失败。 */
export async function createLabelTemplateApi(
  input: CreateLabelTemplateInput,
): Promise<{ id: string }> {
  return { id: String(await createRecord(input)) };
}

/**
 * 复制采用 GET→名称查重→POST→可选 PUT；失败显式暴露已创建模板 ID。
 * 不自动删除部分创建的模板，也不自动重试写入，避免掩盖非事务边界。
 * 空模板只复制主记录；写入完成即返回 ID，副本详情由编辑页独立加载。
 */
export async function copyLabelTemplateApi(
  id: string,
): Promise<{ id: string }> {
  const source = await getLabelTemplateDetailApi(id);
  const name = await copyName(source.name);
  const createdId = await createRecord({
    name,
    typeId: source.typeId,
    description: source.description,
  });
  try {
    // 有配置才生成首个版本；不要为确认写成功再发 GET，避免读失败诱发重复复制。
    if (
      source.labels.length ||
      source.globalLabels.length ||
      source.actionSegments.length
    )
      await saveRecord(String(createdId), { ...source, name });
    return { id: String(createdId) };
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

/** DELETE 接受业务成功后的 null（实测）或 true（文档）；引用锁定等错误仍由业务码判断。 */
export async function deleteLabelTemplateApi(id: string): Promise<void> {
  const result = await request({
    method: "DELETE",
    path: `/label-templates/${numericId(id)}`,
  });
  if (result !== true && result !== null) throw invalidResponse();
}
