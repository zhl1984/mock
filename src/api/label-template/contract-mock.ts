import utils from "@/utils";
import { getModelLabels, getTools, getTypes } from "./contract-test-fixtures";
import type {
  TemplateAttributeDto,
  TemplateConfigDto,
  TemplateDetailDto,
  TemplateLabelDto,
  TemplateListItemDto,
  TemplateMockRequest,
  TemplateResponse,
  TemplateSaveDto,
} from "./dto";

interface StoredTemplate {
  // 主记录保存最新详情；读取历史时只复用当前模板名称。
  detail: TemplateDetailDto;
  // 创建人来自调用上下文，不作为 POST 请求字段提交。
  creatorName: string;
  // 已保存版本独立拷贝，逻辑删除不销毁这些快照。
  versions: TemplateDetailDto[];
  // 删除只影响可访问性，避免模拟成物理删除。
  deleted: boolean;
  // 仅供错误路径测试；接口暂未定义可返回给页面的锁定状态。
  locked: boolean;
}

const records = new Map<number, StoredTemplate>();
let nextTemplateId = 1;
let nextDefinitionId = 1000;
let initialized = false;
let initializing: Promise<void> | undefined;

/**
 * 参数错误与业务冲突都返回文档业务包，由 API 层统一处理。
 * 错误包不携带 data，防止调用方将失败误当空结果。
 */
function failure(
  message: string,
  code = "LABEL_TEMPLATE_SAVE_INVALID",
): TemplateResponse<unknown> {
  return { code, message };
}

/**
 * 返回深拷贝，保证外部草稿和历史版本互不污染。
 * config 的未知扩展也必须保留，不通过字段枚举复制。
 */
function success(data: unknown): TemplateResponse<unknown> {
  return { code: "0", message: "success", data: utils.cloneDeep(data) };
}

/** 在 unknown 请求边界只接受普通对象，数组不能伪装成配置。 */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 服务端 ID 要求正整数，禁止临时字符串和非有限数字。 */
function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** 名称以去除首尾空白后的值判重，避免空白绕过。 */
function isName(value: unknown, max = Infinity): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= max
  );
}

/**
 * 保留动态扩展，只验证已知字段和枚举默认值引用。
 * 不猜测未定义扩展的结构；正式约束确定后替换对应检查。
 */
function validConfig(value: unknown): value is TemplateConfigDto {
  if (
    !isObject(value) ||
    !isName(value.valueType) ||
    typeof value.required !== "boolean" ||
    typeof value.multiple !== "boolean" ||
    !isObject(value.constraint) ||
    !("defaultValue" in value)
  )
    return false;
  // 已知扩展与 JSON 解析口径一致，避免保存成功却不能重新读取。
  if ("readonly" in value && typeof value.readonly !== "boolean") return false;
  for (const key of ["min", "max"])
    if (
      key in value.constraint &&
      value.constraint[key] !== null &&
      !(
        typeof value.constraint[key] === "number" &&
        Number.isFinite(value.constraint[key])
      )
    )
      return false;
  if ("unit" in value.constraint && typeof value.constraint.unit !== "string")
    return false;
  if (
    "options" in value.constraint &&
    (!Array.isArray(value.constraint.options) ||
      !value.constraint.options.every(
        (option) =>
          isObject(option) &&
          typeof option.label === "string" &&
          typeof option.value === "string" &&
          (option.description === null ||
            typeof option.description === "string") &&
          Object.keys(option).every((key) =>
            ["label", "value", "description"].includes(key),
          ),
      ))
  )
    return false;
  const defaultValue = value.defaultValue;
  if (
    defaultValue !== null &&
    typeof defaultValue !== "string" &&
    typeof defaultValue !== "boolean" &&
    !(typeof defaultValue === "number" && Number.isFinite(defaultValue)) &&
    !(
      Array.isArray(defaultValue) &&
      defaultValue.every((entry) => typeof entry === "string")
    )
  )
    return false;
  if (value.valueType !== "ENUM") {
    // 已知类型必须返回可被表单无损读取的默认值，不把错误留到保存后的 GET。
    if (
      !["TEXT", "NUMBER", "BOOLEAN", "DATE", "JSON"].includes(value.valueType)
    )
      return false;
    if (defaultValue === null) return true;
    if (value.valueType === "NUMBER") return typeof defaultValue === "number";
    if (value.valueType === "BOOLEAN") return typeof defaultValue === "boolean";
    if (typeof defaultValue !== "string") return false;
    if (value.valueType === "JSON" && defaultValue.trim()) {
      try {
        JSON.parse(defaultValue);
      } catch {
        return false;
      }
    }
    return true;
  }
  const options = value.constraint.options;
  // 文档未规定选项最少数量，未配置选项仍可保存。
  if (!Array.isArray(options)) return false;
  const names = new Set<string>();
  const values = new Set<string>();
  const duplicateValues = new Set<string>();
  // 名称按已确认交互判重；实际值只在默认关联歧义时拒绝。
  for (const option of options) {
    if (
      !isObject(option) ||
      typeof option.label !== "string" ||
      typeof option.value !== "string" ||
      !(
        option.description === null || typeof option.description === "string"
      ) ||
      names.has(option.label.trim())
    )
      return false;
    names.add(option.label.trim());
    if (values.has(option.value)) duplicateValues.add(option.value);
    values.add(option.value);
  }
  // 默认值使用枚举实际 value；多选和单选不能混用数据类型。
  return (
    defaultValue === null ||
    (value.multiple
      ? Array.isArray(defaultValue) &&
        new Set(defaultValue).size === defaultValue.length &&
        defaultValue.every(
          (entry) => values.has(entry) && !duplicateValues.has(entry),
        )
      : typeof defaultValue === "string" &&
        values.has(defaultValue) &&
        !duplicateValues.has(defaultValue))
  );
}

/**
 * 校验整份保存请求，失败不修改版本、名称或定义 ID。
 * typeId 来自主记录，PUT 不允许修改模板所属类型。
 */
function validSave(value: unknown, typeId: number): value is TemplateSaveDto {
  if (
    !isObject(value) ||
    !isName(value.templateName, 50) ||
    ![0, 1].includes(Number(value.modelMatchEnabled)) ||
    typeof value.modelMatchEnabled !== "number" ||
    !Array.isArray(value.labels) ||
    !value.labels.length
  )
    return false;
  const names = new Set<string>();
  const toolIds = new Set(
    getTools(String(typeId)).map((tool) => Number(tool.id)),
  );
  const modelIds = new Set(
    getModelLabels(String(typeId)).map((model) => Number(model.id)),
  );
  for (const label of value.labels) {
    if (
      !isObject(label) ||
      !isName(label.labelName) ||
      names.has(label.labelName.trim()) ||
      !["NORMAL", "GLOBAL", "ACTION_SEGMENT"].includes(
        String(label.labelType),
      ) ||
      !Array.isArray(label.attributes)
    )
      return false;
    // 全局标签和操作片段不使用标注工具，明确拒绝携带字段而非静默丢弃错误请求。
    if (label.labelType === "GLOBAL" || label.labelType === "ACTION_SEGMENT") {
      if ("annotationToolId" in label || "annotationToolName" in label)
        return false;
    } else if (
      !isId(label.annotationToolId) ||
      !toolIds.has(label.annotationToolId)
    )
      return false;
    // 全局与自定义共同判重；开启匹配时仅校验已选择的模型 ID。
    names.add(label.labelName.trim());
    if (
      value.modelMatchEnabled === 1 &&
      label.modelLabelId != null &&
      (!isId(label.modelLabelId) || !modelIds.has(label.modelLabelId))
    )
      return false;
    if (
      [label.labelColor, label.description, label.modelLabelName].some(
        (field) =>
          field !== undefined && field !== null && typeof field !== "string",
      )
    )
      return false;
    const attributes = new Set<string>();
    for (const attribute of label.attributes) {
      if (
        !isObject(attribute) ||
        !isName(attribute.attributeName) ||
        attributes.has(attribute.attributeName.trim()) ||
        !validConfig(attribute.config)
      )
        return false;
      attributes.add(attribute.attributeName.trim());
    }
  }
  return true;
}

/**
 * 每版重建服务端定义 ID，关闭匹配时关系字段明确返回 null。
 * 不采用请求里的旧 ID，避免两个版本共享标签或属性标识。
 */
function materializeLabels(
  labels: TemplateLabelDto[],
  enabled: 0 | 1,
  typeId: number,
): TemplateLabelDto[] {
  const tools = getTools(String(typeId));
  return labels.map((label) => ({
    id: nextDefinitionId++,
    labelName: label.labelName.trim(),
    labelType: label.labelType,
    // GET 全局不补工具字段；普通标签的工具名称由候选解析。
    ...(label.labelType === "NORMAL"
      ? {
          annotationToolId: label.annotationToolId,
          annotationToolName: tools.find(
            (tool) => Number(tool.id) === label.annotationToolId,
          )?.name,
        }
      : {}),
    labelColor: label.labelColor ?? null,
    description: label.description ?? null,
    modelLabelId: enabled ? label.modelLabelId : null,
    modelLabelName: enabled ? (label.modelLabelName ?? null) : null,
    attributes: label.attributes.map((attribute) => ({
      id: nextDefinitionId++,
      attributeName: attribute.attributeName.trim(),
      ...(enabled &&
      label.labelType === "NORMAL" &&
      attribute.modelAttribute !== undefined
        ? { modelAttribute: attribute.modelAttribute }
        : {}),
      config: utils.cloneDeep(attribute.config),
    })),
  }));
}

/**
 * 演示覆盖全部现有属性；扩展原样保存，约束布局待正式确认。
 * 样例明确区分无默认值、合法的零以及布尔 false。
 */
function sampleAttributes(): TemplateAttributeDto[] {
  return [
    { attributeName: "备注", config: sampleConfig("TEXT", "") },
    { attributeName: "速度", config: sampleConfig("NUMBER", 0) },
    { attributeName: "采集日期", config: sampleConfig("DATE", null) },
    { attributeName: "是否遮挡", config: sampleConfig("BOOLEAN", false) },
    {
      attributeName: "目标状态",
      config: {
        ...sampleConfig("ENUM", "moving"),
        constraint: {
          options: [
            { label: "运动", value: "moving", description: "目标处于运动状态" },
            { label: "静止", value: "still", description: null },
          ],
        },
      },
    },
    { attributeName: "扩展信息", config: sampleConfig("JSON", "{}") },
  ];
}

/** 已知配置与动态扩展共享同一对象，默认值不以真假值判断。 */
function sampleConfig(
  valueType: string,
  defaultValue: TemplateConfigDto["defaultValue"],
): TemplateConfigDto {
  return {
    valueType,
    required: false,
    multiple: false,
    defaultValue,
    constraint: {},
  };
}

/**
 * 仅重置测试夹具内存；候选完全独立，不访问真实类型或模板服务。
 * 样例预存 V1 便于体验编辑；真实创建流程仍保持无版本。
 */
export async function resetLabelTemplateContractMock(): Promise<void> {
  records.clear();
  nextTemplateId = 1;
  nextDefinitionId = 1000;
  const groups = getTypes().filter((group) => group.types.length);
  initialized = true;
  // 候选为空时保持空列表，不创建无效类型样例。
  if (!groups.length) return;
  // 每个分类同时提供匹配开启和关闭样例，支持现有列表筛选验收。
  for (let index = 0; index < 12; index++) {
    const group = groups[index % groups.length]!;
    const type =
      group.types[Math.floor(index / groups.length) % group.types.length]!;
    const enabled = index < groups.length ? 1 : 0;
    const labels: TemplateLabelDto[] = [
      {
        labelName: "目标",
        labelType: "NORMAL",
        annotationToolId: 1,
        labelColor: "#1677ff",
        modelLabelId: 10001,
        modelLabelName: "car",
        attributes: sampleAttributes(),
      },
      {
        labelName: "整体信息",
        labelType: "GLOBAL",
        modelLabelId: 10002,
        modelLabelName: "person",
        attributes: [
          { attributeName: "整体说明", config: sampleConfig("TEXT", null) },
        ],
      },
    ];
    const detail: TemplateDetailDto = {
      id: nextTemplateId++,
      templateName: `${group.name}标签演示模板 ${index + 1}`,
      dataTypeId: Number(type.id),
      dataTypeName: type.name,
      dataTypeCode: type.typeCode ?? "",
      description: "仅本地演示，刷新页面后重置。",
      versionId: 1,
      modelMatchEnabled: enabled,
      labels: materializeLabels(labels, enabled, Number(type.id)),
    };
    records.set(detail.id, {
      detail,
      creatorName: "本地演示",
      versions: [utils.cloneDeep(detail)],
      deleted: false,
      locked: false,
    });
  }
}

/** 测试专用锁定开关，不向正式 DTO 添加虚构项目状态字段。 */
export function setLabelTemplateMockLocked(
  templateId: number,
  locked: boolean,
): void {
  const record = records.get(templateId);
  if (record) record.locked = locked;
}

/**
 * 查询契约只支持名称关键词与分页，不伪造类型或匹配筛选参数。
 * 先过滤再计算总数与分页，保证翻页结果和总量一致。
 */
function listTemplates(
  params: TemplateMockRequest["params"],
): TemplateResponse<unknown> {
  const { pageNo, pageSize, keyword = "" } = params ?? {};
  if (
    !isId(pageNo) ||
    !isId(pageSize) ||
    pageSize > 100 ||
    typeof keyword !== "string" ||
    keyword.length > 50
  ) {
    return failure("分页或搜索参数不合法", "PARAMETER_ERROR");
  }
  const filtered = [...records.values()].filter(
    (record) =>
      !record.deleted &&
      record.detail.templateName
        .toLocaleLowerCase()
        .includes(keyword.trim().toLocaleLowerCase()),
  );
  const list: TemplateListItemDto[] = filtered
    .slice((pageNo - 1) * pageSize, pageNo * pageSize)
    .map(({ detail, creatorName }) => ({
      id: detail.id,
      templateName: detail.templateName,
      dataTypeId: detail.dataTypeId,
      dataTypeName: detail.dataTypeName,
      modelMatchEnabled: detail.modelMatchEnabled,
      creatorName,
      description: detail.description ?? null,
    }));
  return success({ pageNo, pageSize, total: filtered.length, list });
}

/** 活跃模板名称唯一；逻辑删除后允许再次使用该名称。 */
function duplicateName(name: string, exceptId?: number): boolean {
  return [...records.values()].some(
    (record) =>
      !record.deleted &&
      record.detail.id !== exceptId &&
      record.detail.templateName === name.trim(),
  );
}

/**
 * 创建仅保存主记录，首个版本必须经 PUT 生成。
 * 基础校验通过后才分配 ID，失败不会留下空模板。
 */
function createTemplate(
  request: TemplateMockRequest,
): TemplateResponse<unknown> {
  const input = request.data;
  if (
    !isObject(input) ||
    !isName(input.templateName, 50) ||
    !isId(input.dataTypeId) ||
    (input.description !== undefined &&
      input.description !== null &&
      (typeof input.description !== "string" || input.description.length > 200))
  )
    return failure("模板基础信息不合法");
  const type = getTypes()
    .flatMap((group) => group.types)
    .find((entry) => Number(entry.id) === input.dataTypeId);
  if (!type) return failure("数据类型不存在");
  if (duplicateName(input.templateName))
    return failure(
      "同一商户下模板名称已存在",
      "LABEL_TEMPLATE_NAME_DUPLICATED",
    );
  const detail: TemplateDetailDto = {
    id: nextTemplateId++,
    templateName: input.templateName.trim(),
    dataTypeId: input.dataTypeId,
    dataTypeName: type.name,
    dataTypeCode: type.typeCode ?? "",
    description: input.description ?? null,
    versionId: null,
    modelMatchEnabled: 0,
    labels: [],
  };
  records.set(detail.id, {
    detail,
    creatorName: request.creatorName ?? "",
    versions: [],
    deleted: false,
    locked: false,
  });
  return success({ templateId: detail.id });
}

/** 仅供测试的五端点协议夹具，生产 API 不引用；统一返回业务包。 */
export async function requestLabelTemplateMock(
  request: TemplateMockRequest,
): Promise<TemplateResponse<unknown>> {
  // 首次访问初始化测试夹具，后续请求复用内存以验证版本及复制行为。
  if (!initialized) {
    initializing ??= resetLabelTemplateContractMock().catch((error) => {
      initializing = undefined;
      throw error;
    });
    await initializing;
  }
  if (request.path === "/label-templates") {
    if (request.method === "GET") return listTemplates(request.params);
    if (request.method === "POST") return createTemplate(request);
  }
  const match = /^\/label-templates\/(\d+)$/.exec(request.path);
  const record = match ? records.get(Number(match[1])) : undefined;
  if (!record || record.deleted)
    return failure("标签模板不存在", "LABEL_TEMPLATE_NOT_FOUND");
  if (request.method === "GET") {
    const versionId = request.params?.versionId;
    const version =
      versionId === undefined
        ? record.detail
        : record.versions.find((entry) => entry.versionId === versionId);
    if (!version)
      return failure("标签模板版本不存在", "LABEL_TEMPLATE_NOT_FOUND");
    // 名称属于模板主记录，历史查询只冻结该版本的标签配置。
    return success({ ...version, templateName: record.detail.templateName });
  }
  if (request.method !== "PUT" && request.method !== "DELETE")
    return failure("接口操作不存在", "LABEL_TEMPLATE_NOT_FOUND");
  if (record.locked)
    return failure(
      "当前模板被未完成项目引用，暂不允许修改或删除",
      "LABEL_TEMPLATE_LOCKED_BY_PROJECT",
    );
  if (request.method === "DELETE") {
    // 保留版本与定义，只把后续列表和详情访问隐藏。
    record.deleted = true;
    return success(true);
  }
  if (!validSave(request.data, record.detail.dataTypeId))
    return failure("模板名称、标签、属性或模型匹配配置不合法");
  if (duplicateName(request.data.templateName, record.detail.id))
    return failure(
      "同一商户下模板名称已存在",
      "LABEL_TEMPLATE_NAME_DUPLICATED",
    );
  const versionId = record.versions.length + 1;
  // 每次成功 PUT 都产生新版本；请求层不得自动重试此写操作。
  record.detail = {
    ...record.detail,
    templateName: request.data.templateName.trim(),
    versionId,
    modelMatchEnabled: request.data.modelMatchEnabled,
    labels: materializeLabels(
      request.data.labels,
      request.data.modelMatchEnabled,
      record.detail.dataTypeId,
    ),
  };
  record.versions.push(utils.cloneDeep(record.detail));
  return success({ templateId: record.detail.id, versionId });
}
