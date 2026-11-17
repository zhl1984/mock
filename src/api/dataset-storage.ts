import http from "@/api/http";
import { i18n } from "@/locales";

interface FolderResult {
  code?: string | number;
  message?: string;
  data?: unknown;
}

export interface DatasetStorageFolder {
  name: string;
  path: string;
}
export interface DatasetStorageFolders {
  address: string;
  folders: DatasetStorageFolder[];
  cursor: string | null;
}
/** 仅列举后端授权根目录的一级文件夹，不把样例统计或文件路径冒充目录。 */
export async function getDatasetStorageFolders(
  merchantId: string,
  cursor?: string,
): Promise<DatasetStorageFolders> {
  // 目录服务尚未部署时保留表单，由扫描区域反馈，不能触发整页404。
  const response = await http
    .get<FolderResult>("/upload-trial/folders", {
      params: { merchantId, cursor },
      skipError: true,
      skipNotFoundRedirect: true,
    })
    .catch((cause: unknown) => {
      if (
        cause &&
        typeof cause === "object" &&
        "status" in cause &&
        cause.status === 404
      )
        throw new Error(
          i18n.global.t("datasetImport.folderServiceUnavailable"),
        );
      throw cause;
    });
  const result = response.data;
  // HTTP成功不代表目录业务成功，优先保留后端的具体原因。
  if (!result || !["0", 0].includes(result.code ?? ""))
    throw new Error(
      result?.message || i18n.global.t("datasetImport.folderScanFailed"),
    );
  const value = result.data as Partial<DatasetStorageFolders> | null;
  if (
    !value ||
    typeof value.address !== "string" ||
    !/^s3:\/\/[^/]+\/[^?#]*\/$/.test(value.address) ||
    !Array.isArray(value.folders) ||
    value.folders.some((folder) => {
      // 目录名称与路径必须一致，且不允许越界、编码路径、控制字符或嵌套目录。
      return (
        !folder ||
        typeof folder.name !== "string" ||
        !folder.name ||
        typeof folder.path !== "string" ||
        folder.path !== `${folder.name}/` ||
        /[/\\%]/.test(folder.name) ||
        [".", ".."].includes(folder.name) ||
        [...folder.name].some((character) => character.charCodeAt(0) < 32)
      );
    }) ||
    (value.cursor !== null && typeof value.cursor !== "string")
  )
    throw new Error(i18n.global.t("datasetImport.folderResponseInvalid"));
  return {
    address: value.address,
    folders: value.folders,
    cursor: value.cursor ?? null,
  };
}
