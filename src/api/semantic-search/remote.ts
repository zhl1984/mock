import axios from "axios";
import { i18n } from "@/locales";
import utils from "@/utils";
import type {
  SearchState,
  SearchDataset,
  SearchQuery,
  SearchSnapshot,
  GenerateInput,
  SearchSettings,
} from "./types";

// Tests retain deterministic project fixtures; running pages use only the deployed real API.
export const liveSearchEnabled = !import.meta.env.VITEST;
export const liveSearchRoot =
  "https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443/api/platform";
const client = axios.create({
  baseURL: liveSearchRoot,
  timeout: 120000,
  withCredentials: false,
});
interface Result<T> {
  code: string;
  message?: string;
  data?: T;
}
/** Only this API module adapts the demo transport, with no mock fallback on errors. */
export async function remoteRequest<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  data?: unknown,
): Promise<T> {
  try {
    const response = await client.request<Result<T>>({
      method,
      url: path,
      data,
      ...(data instanceof Blob
        ? { headers: { "Content-Type": "application/octet-stream" } }
        : {}),
    });
    if (response.data.code !== "0")
      throw new Error(
        response.data.message || i18n.global.t("semanticSearch.failed"),
      );
    return response.data.data as T;
  } catch (error) {
    if (axios.isAxiosError<Result<never>>(error))
      throw new Error(
        error.response?.data?.message ||
          i18n.global.t("semanticSearch.serviceUnavailable"),
      );
    throw error;
  }
}
/** Fetch durable server state; images and upload metadata are real, not seed data. */
export async function loadRemoteState(): Promise<SearchState> {
  const state = await remoteRequest<SearchState>("GET", "/state");
  if (
    !state ||
    !Array.isArray(state.datasets) ||
    !Array.isArray(state.images) ||
    !state.settings
  )
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return state;
}
/** Named API calls keep request details out of pages and stores. */
export const searchRemote = (userId: string, query: SearchQuery) =>
  remoteRequest<SearchSnapshot>("POST", "/searches", { userId, query });
export const updateRemoteDataset = (
  id: number,
  patch: Pick<Partial<SearchDataset>, "autoVector" | "sceneIds">,
) => remoteRequest<void>("PUT", `/datasets/${id}`, patch);
export const buildRemoteVectors = (id: number) =>
  remoteRequest<{ id: string }>("POST", `/datasets/${id}/vectors`);
export const generateRemoteDataset = (input: GenerateInput) =>
  remoteRequest<SearchDataset>("POST", "/datasets/generate", input);
export const saveRemoteSettings = (settings: SearchSettings) =>
  remoteRequest<void>("PUT", "/settings", settings);
export interface ConnectionTest {
  ok: boolean;
  dimension?: number;
  model?: string;
  bucket?: string;
  elapsedMs?: number;
  operations?: string[];
}
/** Vector testing performs actual text encoding and verifies returned dimension. */
export const testVectorConnection = (endpoint: string) =>
  remoteRequest<ConnectionTest>("POST", "/test/vector", { endpoint });
/** Storage testing performs a write/read/delete probe against the configured S3 bucket. */
export const testStorageConnection = (
  connection: SearchSettings["connections"][number],
) => remoteRequest<ConnectionTest>("POST", "/test/storage", connection);
export interface StorageScan {
  id: string;
  count: number;
  failed: number;
}
export const scanRemoteStorage = (
  connection: SearchSettings["connections"][number],
) => remoteRequest<StorageScan>("POST", "/storage/scan", connection);
export interface ImportInput {
  name: string;
  description: string;
  sceneIds: number[];
  autoVector: boolean;
  source: "browser" | "storage";
  files?: File[];
  scanId?: string;
  onProgress?: (percent: number) => void;
}
/** Chunk acknowledgements drive progress. Retrying the same File resumes from server offset. */
const uploadIds = new WeakMap<File, string>();
export async function importRemoteDataset(
  input: ImportInput,
): Promise<SearchDataset> {
  const uploads: string[] = [];
  const files = input.files ?? [];
  const total = files.reduce((sum, file) => sum + file.size, 0);
  let completed = 0;
  for (const file of files) {
    let id = uploadIds.get(file);
    if (!id) {
      id = utils.createUUID();
      uploadIds.set(file, id);
    }
    const current = await remoteRequest<{ offset: number }>(
      "GET",
      `/uploads/${id}`,
    );
    if (
      !Number.isSafeInteger(current.offset) ||
      current.offset < 0 ||
      current.offset > file.size
    )
      throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
    for (let offset = current.offset; offset < file.size; ) {
      const end = Math.min(offset + 4 * 1024 * 1024, file.size);
      const params = new URLSearchParams({
        name: file.name,
        offset: String(offset),
        last: String(end === file.size),
      });
      const result = await remoteRequest<{ offset: number }>(
        "PUT",
        `/uploads/${id}?${params}`,
        file.slice(offset, end),
      );
      if (!Number.isSafeInteger(result.offset) || result.offset !== end)
        throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
      offset = result.offset;
      input.onProgress?.(
        Math.round(((completed + offset) / Math.max(total, 1)) * 100),
      );
    }
    completed += file.size;
    uploads.push(id);
  }
  return remoteRequest<SearchDataset>("POST", "/imports", {
    name: input.name,
    description: input.description,
    sceneIds: input.sceneIds,
    autoVector: input.autoVector,
    source: input.source,
    uploads,
    scanId: input.scanId,
  });
}
