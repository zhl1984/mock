import { readMockStorage, compareAndSwapMockStorage } from "@/api/mock-storage";
import { applyDesignAction, createExport } from "./domain";
import { isDesignState } from "./validation";
import type { DesignAction, DesignState, PublishedResult } from "./types";
export type * from "./types";
const KEY = "multimodal-annotation-design-v1";

/** 读取设计模拟配置、任务及结果；本地文件与静态内置样例共用相同契约。 */
export async function getMultimodalDesign(): Promise<DesignState> {
  const state = await readMockStorage(KEY, isDesignState);
  if (!state) throw new Error("missingSeed");
  return state;
}
/** 原子保存业务操作；竞争失败不覆盖另一个页面已完成的审核和发布。 */
export async function performMultimodalAction(
  previous: DesignState,
  action: DesignAction,
): Promise<DesignState> {
  const next = applyDesignAction(previous, action);
  if (!(await compareAndSwapMockStorage(KEY, previous, next)))
    throw new Error("conflict");
  return next;
}
/** 导出选定正式版本的原生或空间子集JSON包，不请求或复制任何素材本体。 */
export function downloadMultimodalResult(
  result: PublishedResult,
  format: "native" | "coco" | "yolo",
): void {
  const data = createExport(result, format);
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${result.id}-v${result.version}-${format}.json`;
  anchor.click();
  // 点击后的下一轮事件释放URL，允许浏览器先取得完整下载内容。
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
