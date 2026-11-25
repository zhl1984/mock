import { BREADCRUMB_STORAGE_KEY } from "@/constants/storage";

/** 仅需浏览器的导航和缓存能力，便于验证切换后的执行顺序。 */
interface MerchantSessionBrowser {
  sessionStorage: Pick<Storage, "removeItem">;
  location: Pick<Location, "origin" | "replace">;
}

/** Cookie 切换后完整加载站点根地址，替换当前历史记录并重建全部内存状态。 */
export function reloadMerchantSession(
  browser: MerchantSessionBrowser = window,
): void {
  browser.sessionStorage.removeItem(BREADCRUMB_STORAGE_KEY);
  browser.location.replace(browser.location.origin);
}
