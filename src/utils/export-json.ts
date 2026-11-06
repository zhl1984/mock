import { downloadBuffer } from "@/utils/download";

const JSON_MIME = "application/json";

/** 控制字符和 Windows 保留符号不能出现在下载文件名中。 */
function sanitizeFileName(fileName: string): string {
  return Array.from(fileName)
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || '<>:"/\\|?*'.includes(char) ? "_" : char;
    })
    .join("");
}

/**
 * 把业务名称整理成可保存的 JSON 文件名。
 * 已带 .json 时不重复追加；整理后仍为空则拒绝下载。
 */
function normalizeJsonFileName(fileName: string): string {
  const sanitized = sanitizeFileName(fileName)
    .trim()
    .replace(/[. ]+$/g, "");
  if (!sanitized) throw new Error("fileName must not be blank");
  return /\.json$/i.test(sanitized) ? sanitized : `${sanitized}.json`;
}

/**
 * 将数据格式化为缩进 JSON 并触发浏览器下载。
 * 只负责生成文件，不校验业务字段；调用方传入当前需要导出的数据。
 */
export function exportJson(options: { fileName: string; data: unknown }): void {
  const json = JSON.stringify(options.data, null, 2);
  // undefined 无法形成 JSON 文本，避免下载空文件。
  if (json === undefined) throw new Error("data must not be undefined");
  downloadBuffer(
    new Blob([json], { type: JSON_MIME }),
    normalizeJsonFileName(options.fileName),
    JSON_MIME,
  );
}
