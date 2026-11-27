import type {
  AnnotationDesigner,
  AnnotationDesignerListParams,
  AnnotationTool,
  AnnotationTypePageParams,
  AnnotationTypeRecord,
  CreateAnnotationTypeInput,
  CreateAnnotationTypeParams,
  UpdateAnnotationTypeInput,
} from "@/api/development-config";
import { i18n } from "@/locales";
import utils from "@/utils";
import { matches, pageOf, requireRecord } from "./collection";

const tools: AnnotationTool[] = [
  {
    toolId: 1,
    toolCode: "rect",
    toolName: "矩形框",
    toolDesc: "定位图像中的对象",
    toolProperties: [{ code: "coordinates", name: "坐标", type: "json" }],
  },
  {
    toolId: 2,
    toolCode: "cuboid",
    toolName: "立体框",
    toolDesc: "定位点云中的对象",
    toolProperties: [
      { code: "length", name: "长度", type: "number" },
      { code: "visible", name: "可见", type: "boolean" },
    ],
  },
];

const designers: AnnotationDesigner[] = [
  {
    designerId: 1,
    designerCode: "CT",
    designerName: "CT 医学影像标注设计器",
    designerDesc: "医学切片及病灶标注",
    inputFormats: "DICOM",
    outputFormats: "JSON",
    presetType: "PLATFORM_PRESET",
    status: "ENABLED",
    tools: [toDesignerTool(tools[0]!)],
  },
  {
    designerId: 2,
    designerCode: "POINT_CLOUD",
    designerName: "3D 点云融合标注设计器",
    designerDesc: "多传感器感知目标标注",
    inputFormats: "nuScenes,KITTI,Waymo TFRecord",
    outputFormats: "JSON",
    presetType: "PLATFORM_PRESET",
    status: "ENABLED",
    tools: [toDesignerTool(tools[1]!)],
  },
];

const typeNames = [
  "肺部",
  "自动驾驶 3D 点云",
  "腹部",
  "盆腔",
  "头颈部",
  "道路环境感知",
  "胸部",
  "脊柱",
  "路口目标识别",
  "全身骨骼",
  "车道边界识别",
  "颅脑",
  "高速道路车辆",
  "心脏",
  "室外三维检测",
  "乳腺",
  "城市主干道点云",
  "肝脏",
  "校区行人",
  "胰腺",
  "夜间点云目标",
  "肾脏",
  "低速园区车辆",
  "骨折",
];
const annotationTypes: AnnotationTypeRecord[] = typeNames.map((name, index) => {
  const pointCloud = [1, 5, 8, 10, 12, 14, 16, 18, 20, 22].includes(index);
  const designer = designers[Number(pointCloud)]!;
  const formats = designer.inputFormats.split(",");
  return {
    annotationTypeId: index + 1,
    annotationTypeName: name,
    annotationTypeDesc: index % 4 === 0 ? "" : `${name}设计演示`,
    dataFormat: formats[index % formats.length]!,
    designerId: designer.designerId,
    designerName: designer.designerName,
    isUsed: index < 2,
    status: index >= 20 && index % 2 === 0 ? "DISABLED" : "ENABLED",
  };
});
let nextTypeId = annotationTypes.length + 1;

/** 设计器与属性绑定共享同一套工具编码。 */
function toDesignerTool(tool: AnnotationTool) {
  return {
    status: "ENABLED" as const,
    toolDesc: tool.toolDesc,
    toolId: tool.toolId,
    toolName: tool.toolName,
    toolProperties: {
      description: tool.toolDesc,
      value: tool.toolCode,
      name: tool.toolName,
      properties: tool.toolProperties.map(({ code, name }) => ({ code, name })),
    },
  };
}

/** 返回页面已有的开发配置校验提示。 */
function validationMessage() {
  return i18n.global.t("developmentConfig.api.validationFailed");
}

/** 按状态查询设计器。 */
export function listDesigners({ status }: AnnotationDesignerListParams) {
  return utils.cloneDeep(
    designers.filter((designer) => !status || status === designer.status),
  );
}

/** 查询指定设计器和工具。 */
export function getDesigner(id: string | number) {
  return utils.cloneDeep(
    requireRecord(
      designers,
      (row) => row.designerId === Number(id),
      validationMessage(),
    ),
  );
}

/** 标注类型支持状态与多字段搜索，筛选发生在分页之前。 */
export function listAnnotationTypes(params: AnnotationTypePageParams) {
  const rows = annotationTypes.filter(
    (row) =>
      (!params.status || params.status === row.status) &&
      matches(
        params.keyword,
        row.annotationTypeName,
        row.annotationTypeDesc,
        row.designerName,
        row.dataFormat,
      ),
  );
  return pageOf(rows, params.pageNo, params.pageSize);
}

/** 读取场景下拉框使用的标注类型。 */
export function getAnnotationType(id: string | number) {
  return utils.cloneDeep(
    requireRecord(
      annotationTypes,
      (row) => row.annotationTypeId === Number(id),
      validationMessage(),
    ),
  );
}

/** 写入前验证名称及设计器支持格式。 */
function normalizeType(input: CreateAnnotationTypeInput, currentId?: number) {
  const name = input.annotationTypeName.trim();
  const designer = getDesigner(input.designerId);
  if (
    !name ||
    !designer.inputFormats.split(",").includes(input.dataFormat) ||
    annotationTypes.some(
      (row) =>
        row.annotationTypeName === name && row.annotationTypeId !== currentId,
    )
  )
    throw new Error(validationMessage());
  return {
    ...input,
    annotationTypeName: name,
    annotationTypeDesc: input.annotationTypeDesc?.trim() ?? "",
    designerName: designer.designerName,
  };
}

/** 创建标注类型并分配会话内唯一编号。 */
export function createAnnotationType(
  input: CreateAnnotationTypeInput,
  params: CreateAnnotationTypeParams,
) {
  const fields = normalizeType(input);
  annotationTypes.unshift({
    ...fields,
    annotationTypeId: nextTypeId++,
    isUsed: false,
    status: params.status ?? "ENABLED",
  });
  return true;
}

/** 更新未被使用的类型并保留编号和状态。 */
export function updateAnnotationType(
  id: string | number,
  input: UpdateAnnotationTypeInput,
) {
  const row = requireRecord(
    annotationTypes,
    (item) => item.annotationTypeId === Number(id),
    validationMessage(),
  );
  if (row.isUsed) throw new Error(validationMessage());
  Object.assign(row, normalizeType(input, row.annotationTypeId));
  return true;
}

/** 删除未被使用的类型。 */
export function deleteAnnotationType(id: string | number) {
  const row = getAnnotationType(id);
  if (row.isUsed) throw new Error(validationMessage());
  annotationTypes.splice(
    annotationTypes.findIndex(
      (item) => item.annotationTypeId === row.annotationTypeId,
    ),
    1,
  );
  return true;
}

/** 读取标签属性可绑定的工具。 */
export function listAnnotationTools() {
  return utils.cloneDeep(tools);
}
