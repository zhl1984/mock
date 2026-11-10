import { escapeHtml } from "./document.mjs";

/** HTML附件复用正文插入与保存；请求完成后核对文档编辑会话，防止串页。 */
export function mountHtmlFiles({
  editable,
  identity,
  rememberSelection,
  insert,
  toast,
  endpoint,
}) {
  const root = globalThis.document;
  const $ = (id) => root.getElementById(id);
  let uploading = false;
  $("insert-html").addEventListener("click", () => {
    if (!editable() || uploading) return;
    // 文件选择器打开前保存正文光标，返回后仍插入原位置。
    rememberSelection();
    $("html-file").click();
  });
  $("html-file").addEventListener("change", async () => {
    const file = $("html-file").files[0];
    if (!file || uploading || !editable()) return;
    const context = identity();
    uploading = true;
    $("insert-html").disabled = true;
    try {
      // 前端先反馈格式和大小，服务端仍以实际字节重新校验。
      if (!/\.html?$/i.test(file.name)) throw new Error("请选择单个HTML文件");
      if (!file.size || file.size > 20 * 1024 * 1024)
        throw new Error("HTML文件须非空且不超过20MB");
      toast("HTML上传中…");
      // 直接上传原始字节，避免大HTML再经Base64膨胀。
      const response = await globalThis.fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: await file.arrayBuffer(),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || "HTML上传失败，请重试");
      // 仅使用服务端约定的内容哈希地址，不接受任意跳转链接。
      if (!/^\.\/assets\/html\/[a-f0-9]{64}\.html$/.test(result.url || ""))
        throw new Error("HTML访问地址无效");
      // 请求期间允许导航，但迟到响应不能写入另一篇文档。
      if (!editable() || identity() !== context)
        throw new Error(
          "HTML已上传；页面已切换或结束编辑，未插入文档，请返回原文档重新上传",
        );
      // 正文保存相对链接，复制地址才补全当前部署的域名与base。
      insert(
        `<p><a href="${escapeHtml(result.url)}" target="_blank" rel="noopener noreferrer">查看 HTML 文件</a></p><p><br></p>`,
      );
      $("html-link").value = new root.defaultView.URL(
        result.url,
        root.defaultView.location.href,
      ).href;
      $("html-link-dialog").showModal();
      toast("HTML已上传并插入链接");
    } catch (error) {
      toast(error.message || "HTML上传失败，请重试");
    } finally {
      // 所有退出路径都恢复上传入口，允许重新选择同一个文件。
      uploading = false;
      $("insert-html").disabled = false;
      $("html-file").value = "";
    }
  });
  $("copy-html-link").addEventListener("click", async () => {
    const input = $("html-link");
    try {
      await root.defaultView.navigator.clipboard.writeText(input.value);
      toast("链接已复制");
    } catch {
      // 非安全上下文可能没有剪贴板API；保留可选择的地址供用户手动复制。
      input.select();
      const copied = root.execCommand?.("copy");
      toast(copied ? "链接已复制" : "请选择地址并手动复制链接");
    }
  });
}
