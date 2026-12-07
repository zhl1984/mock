import {
  readModelSearchSettings,
  writeModelSearchSettings,
} from "@/mock/configuration/model-search-settings";
import type { SearchSettings } from "./semantic-search/types";

/** 读取本地检索模型目录及表单所需配置。 */
export async function getLocalModelSearchSettings(): Promise<SearchSettings> {
  return readModelSearchSettings();
}

/** 保存检索模型的本地配置，供列表和表单共用。 */
export async function saveLocalModelSearchSettings(
  settings: SearchSettings,
): Promise<void> {
  await writeModelSearchSettings(settings);
}
