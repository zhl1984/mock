import type { DemoLabelAttribute } from "@/views/scenario-iframe/layouts/demo/types";

/** 将合法数值转为 number，空值不参与范围校验。 */
function toNumber(value: unknown): number | undefined {
  if (value === "" || value == null) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

/** 属性编辑与批量提交共用字段规则，避免 iframe 拆分后校验不一致。 */
export function validateDemoAttribute(
  attribute: DemoLabelAttribute,
  value: unknown,
): string {
  const constraint = attribute.config.constraint;
  if (
    attribute.config.required &&
    (value === undefined || value === null || value === "")
  )
    return "此字段不能为空";
  const maxLength = toNumber(constraint?.maxLength);
  if (
    typeof value === "string" &&
    maxLength !== undefined &&
    value.length > maxLength
  )
    return `长度不能超过 ${maxLength}`;
  const number = toNumber(value);
  const min = toNumber(constraint?.min);
  if (number !== undefined && min !== undefined && number < min)
    return `不能小于 ${min}`;
  const max = toNumber(constraint?.max);
  if (number !== undefined && max !== undefined && number > max)
    return `不能大于 ${max}`;
  return "";
}

/** 返回完整对象的字段错误，调用方负责定位对象与展示提示。 */
export function validateDemoValues(
  attributes: DemoLabelAttribute[],
  values: Record<string, unknown>,
) {
  return attributes.flatMap((attribute) => {
    const message = validateDemoAttribute(
      attribute,
      values[String(attribute.attributeId)],
    );
    return message ? [{ field: String(attribute.attributeId), message }] : [];
  });
}
