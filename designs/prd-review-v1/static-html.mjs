import { escapeHtml } from "./document.mjs";

export const htmlLimit = 20 * 1024 * 1024;
export const htmlPolicy =
  "default-src 'none'; script-src 'none'; style-src 'unsafe-inline' http: https:; img-src data: http: https:; font-src data: http: https:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

/** 隔离原HTML并保留静态样式；策略内置于文件，静态发布不依赖额外响应头。 */
export function staticHtml(content) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escapeHtml(htmlPolicy)}"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HTML静态文件</title><style>html,body{margin:0;height:100%}iframe{display:block;width:100%;height:100%;border:0}</style></head><body><iframe title="HTML静态文件" sandbox="" referrerpolicy="no-referrer" srcdoc="${escapeHtml(content)}"></iframe></body></html>`;
}
