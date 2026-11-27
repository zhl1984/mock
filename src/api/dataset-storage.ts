import { listDatasetStorageFolders } from "@/mock/datasets/datasets";

/** 商户根目录下的一层模拟文件夹，不包含真实存储地址或凭据。 */
export interface DatasetStorageFolder {
  name: string;
  path: string;
}
export interface DatasetStorageFolders {
  address: string;
  folders: DatasetStorageFolder[];
  cursor: string | null;
}

/** 分页列出本地商户样例目录；路径与商户均由模拟模块校验。 */
export async function getDatasetStorageFolders(
  merchantId: string,
  cursor?: string,
): Promise<DatasetStorageFolders> {
  return listDatasetStorageFolders(merchantId, cursor);
}
