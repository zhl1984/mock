import { createServer, request as proxyRequest } from "node:http";
import { readFile, writeFile, mkdir, rename, unlink } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { URL } from "node:url";
import process from "node:process";
import console from "node:console";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, basename, resolve } from "node:path";

import { TextDecoder } from "node:util";
import { htmlLimit, htmlPolicy, staticHtml } from "./static-html.mjs";

import {
  readIterations,
  updateIterations,
  requirementUnits,
  assignIteration,
} from "./iterations.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const hash = (content) => createHash("sha256").update(content).digest("hex");

/** 标题没有迭代高亮单位，但编辑标题仍应留下修订；代码块内的 # 不算标题。 */
function revisionUnits(content) {
  const body = readIterations(content).body;
  const units = requirementUnits(body);
  const codeLines = new Set(
    units
      .filter((unit) => unit.kind === "code")
      .flatMap((unit) =>
        Array.from(
          { length: unit.end - unit.start },
          (_, index) => unit.start + index,
        ),
      ),
  );
  const headings = body.split("\n").flatMap((text, index) => {
    if (codeLines.has(index)) return [];
    // 表头保持正常视觉，但字段含义变化必须进入本轮修订。
    if (
      text.trim().startsWith("|") &&
      /^\|[\s:|-]+\|$/.test((body.split("\n")[index + 1] || "").trim())
    ) {
      return [
        {
          key:
            "table-header:" +
            text
              .trim()
              .split(/(?<!\\)\|/)
              .map((cell) => cell.trim())
              .join("|"),
          text,
        },
      ];
    }
    if (!/^#{1,6} /.test(text)) return [];
    return [
      {
        key: "heading:" + text.replace(/^#+ /, "").replace(/\*\*|\s/g, ""),
        text,
      },
    ];
  });
  return [...units, ...headings].filter((unit) => revisionText(unit.text));
}

/** 修订使用可读文字；图片只保留名称，不能把 Markdown 源码或资源地址抄入摘要。 */
function revisionText(text) {
  return text
    .replace(
      /!\[([^\]]*)\]\([^)]*\)/g,
      (_, name) => `图片“${name || "未命名"}”`,
    )
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^(?:[-*>]\s+|\d+\.\s+)/gm, "")
    .replace(/[*`]/g, "")
    .replace(/\s*\|\s*/g, " / ")
    .replace(/\s+/g, " ")
    .replace(/^\s*\/|\/\s*$/g, "")
    .trim();
}

/** 自动保存合并的是本轮功能摘要，而非整篇正文差异；删除仍保留可追溯的文字。 */
function summarizeRevision(added, deleted) {
  const summarize = (label, units) => {
    const entries = [
      ...new Set(units.map((unit) => revisionText(unit.text))),
    ].filter(Boolean);
    if (!entries.length) return "";
    const excerpts = entries.slice(0, 3).map((entry) => {
      if (entry.length <= 100) return entry;
      const sentence = entry.slice(0, 100).lastIndexOf("。");
      return entry.slice(0, sentence >= 40 ? sentence + 1 : 100) + "…";
    });
    const remaining = entries.length > 3 ? `；另 ${entries.length - 3} 项` : "";
    return `${label}：${excerpts.join("；")}${remaining}`;
  };
  return [
    added.length && deleted.length ? "修改需求：" : "",
    summarize("新增", added),
    summarize("删除", deleted),
  ]
    .filter(Boolean)
    .join("\n");
}

/** 同一文件串行处理版本校验和写入，旧浏览器不能覆盖较新的文档。 */
export function createReviewServer(
  directory = join(root, "documents"),
  ids = ["login", "project-list", "project-create"],
  assetsDirectory = join(directory, "assets"),
  options = {},
) {
  let saves = Promise.resolve();
  const sessions = new Map();
  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(body));
    };
    const pathname = new URL(req.url, "http://localhost").pathname;
    // 修订仅允许本地显式编辑，复用正文保存队列避免覆盖同时发生的自动修订。
    if (pathname === "/revisions") {
      if (req.method !== "PUT") return send(405, { message: "不支持的操作" });
      if (
        !options.manifestPath ||
        !["http://127.0.0.1:4311", "http://127.0.0.1:3000"].includes(
          req.headers.origin,
        )
      )
        return send(403, { message: "不允许修改修订记录" });
      let body = "";
      try {
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 1024 * 1024)
            return send(413, { message: "修订记录过大" });
        }
        const data = JSON.parse(body);
        if (
          typeof data.module !== "string" ||
          !Array.isArray(data.previous) ||
          !Number.isInteger(data.index) ||
          data.index < 0 ||
          typeof data.date !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
          Number.isNaN(Date.parse(data.date)) ||
          new Date(data.date).toISOString().slice(0, 10) !== data.date ||
          typeof data.version !== "string" ||
          typeof data.content !== "string" ||
          !data.content.trim()
        )
          return send(400, { message: "请填写有效日期和修改内容" });
        saves = saves
          .then(async () => {
            const manifest = JSON.parse(
              await readFile(options.manifestPath, "utf8"),
            );
            const records = manifest.revisions?.[data.module];
            if (
              !manifest.pages.some((page) => page.module === data.module) ||
              !Array.isArray(records) ||
              !records[data.index]
            )
              return send(404, { message: "修订记录不存在" });
            if (JSON.stringify(records) !== JSON.stringify(data.previous))
              return send(409, { message: "修订记录已变化，请刷新后重新编辑" });
            records[data.index] = {
              ...records[data.index],
              date: data.date,
              version: data.version.trim(),
              content: data.content.trim(),
            };
            const temporary = options.manifestPath + ".tmp";
            await writeFile(
              temporary,
              JSON.stringify(manifest, null, 2) + "\n",
              "utf8",
            );
            await rename(temporary, options.manifestPath);
            send(200, { revisions: records });
          })
          .catch(() => send(500, { message: "修订保存失败，请重试" }));
        await saves;
      } catch {
        send(400, { message: "修订内容格式错误" });
      }
      return;
    }
    // HTML作为独立静态附件保存，不把上传内容注入PRD或业务页面。
    if (pathname === "/html-files") {
      if (req.method !== "POST") return send(405, { message: "不支持的操作" });
      if (
        !["http://127.0.0.1:4311", "http://127.0.0.1:3000"].includes(
          req.headers.origin,
        )
      )
        return send(403, { message: "不允许的上传来源" });
      try {
        const name = decodeURIComponent(req.headers["x-file-name"] || "");
        if (
          !/\.html?$/i.test(name) ||
          /[/\\]/.test(name) ||
          [...name].some((character) => character.charCodeAt(0) < 32)
        )
          return send(400, { message: "请选择单个HTML文件" });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > htmlLimit)
            return send(413, { message: "HTML文件不能超过20MB" });
          chunks.push(chunk);
        }
        const bytes = Buffer.concat(chunks);
        const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        if (
          !content.trim() ||
          content.includes("\0") ||
          !/<(?:!doctype\s+html|html|head|body|h[1-6]|main|section|div|p|svg|table|img)(?:\s|>|\/)/i.test(
            content,
          )
        )
          return send(400, { message: "请上传UTF-8编码的有效HTML文件" });
        const filename = hash(bytes) + ".html";
        await mkdir(join(assetsDirectory, "html"), { recursive: true });
        await writeFile(
          join(assetsDirectory, "html", filename),
          staticHtml(content),
          "utf8",
        );
        return send(201, { url: "./assets/html/" + filename });
      } catch {
        return send(400, { message: "HTML上传失败，请检查文件编码后重试" });
      }
    }
    if (pathname === "/images" && req.method === "POST") {
      if (
        !["http://127.0.0.1:4311", "http://127.0.0.1:3000"].includes(
          req.headers.origin,
        )
      )
        return send(403, { message: "不允许的上传来源" });
      try {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 7 * 1024 * 1024)
            return send(413, { message: "图片不能超过5MB" });
        }
        const data = JSON.parse(body);
        const formats = {
          "image/png": "png",
          "image/jpeg": "jpg",
          "image/webp": "webp",
          "image/gif": "gif",
        };
        const extension = formats[data.type];
        if (!extension || typeof data.data !== "string")
          return send(400, { message: "仅支持PNG、JPEG、WebP和GIF图片" });
        const bytes = Buffer.from(data.data, "base64");
        if (bytes.length > 5 * 1024 * 1024)
          return send(413, { message: "图片不能超过5MB" });
        const valid =
          extension === "png"
            ? bytes
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            : extension === "jpg"
              ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
              : extension === "gif"
                ? /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString())
                : bytes.subarray(0, 4).toString() === "RIFF" &&
                  bytes.subarray(8, 12).toString() === "WEBP";
        if (!valid) return send(400, { message: "图片内容与格式不匹配" });
        const name = hash(bytes) + "." + extension;
        await mkdir(join(assetsDirectory, "uploads"), { recursive: true });
        await writeFile(join(assetsDirectory, "uploads", name), bytes);
        return send(201, { url: "./assets/uploads/" + name });
      } catch {
        return send(400, { message: "图片上传失败，请检查文件后重试" });
      }
    }
    if (pathname.startsWith("/documents/")) {
      const id = pathname.slice("/documents/".length);
      if (!ids.includes(id)) return send(404, { message: "未登记的文档" });
      if (!["GET", "PUT"].includes(req.method))
        return send(405, { message: "不支持的操作" });
      try {
        const path = join(directory, id + ".md");
        if (req.method === "GET") {
          const content = await readFile(path, "utf8");
          return send(200, {
            content,
            version: hash(content),
            file: "designs/prd-review-v1/documents/" + id + ".md",
          });
        }
        // 预览仅由本机页面写入，阻止其他网站跨源触发文件修改。
        if (
          !["http://127.0.0.1:4311", "http://127.0.0.1:3000"].includes(
            req.headers.origin,
          )
        )
          return send(403, { message: "不允许的保存来源" });
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 1024 * 1024)
            return send(413, { message: "文档过大" });
        }
        let data;
        try {
          data = JSON.parse(body);
        } catch {
          return send(400, { message: "保存内容格式错误" });
        }
        if (
          typeof data.content !== "string" ||
          typeof data.version !== "string"
        )
          return send(400, { message: "缺少正文或版本" });
        saves = saves
          .then(async () => {
            const current = await readFile(path, "utf8");
            if (hash(current) !== data.version)
              return send(409, {
                message:
                  "文件已由其他窗口或本地工具修改，请先复制当前修改再重新加载",
              });
            let content = data.content;
            // 未迁移文档仍按原样保存；读取时补出的基线不代表已建立迭代元数据。
            if (
              !options.manifestPath ||
              !current.startsWith("<!-- page-prd-iterations ")
            ) {
              await writeFile(path, content, "utf8");
              return send(200, { version: hash(content), content });
            }
            const previous = readIterations(current);
            if (
              !previous.iterations.includes(data.iteration) ||
              typeof data.editSession !== "string" ||
              !data.editSession.trim() ||
              data.editSession.length > 200
            )
              return send(400, { message: "请选择文档已有迭代并提供编辑会话" });
            const manifest = JSON.parse(
              await readFile(options.manifestPath, "utf8"),
            );
            const page = manifest.pages.find((page) => page.id === id);
            if (!page || typeof page.module !== "string")
              return send(400, { message: "文档未登记所属模块" });
            const records = manifest.revisions?.[page.module] ?? [];
            const sessionKey = JSON.stringify([id, data.editSession]);
            const session = sessions.get(sessionKey);
            // 不能复用历史 ID，亦不能把其他会话的编辑累计进旧基线。
            if (
              (!session &&
                records.some(
                  (record) =>
                    record.id === data.editSession && record.pageId === id,
                )) ||
              (session &&
                (session.last !== current ||
                  session.iteration !== data.iteration))
            )
              return send(409, { message: "编辑会话已过期，请重新开始编辑" });
            const baseline = session?.baseline ?? current;
            // 归属只从磁盘推导；保留本轮主动加粗结果，基线仅恢复已删除的旧条目。
            content = updateIterations(
              current,
              readIterations(data.content).body,
              data.iteration,
              baseline,
            );
            // 仅接受明确的选文操作，忽略客户端提交的owners元数据。
            if (data.assignUnits !== undefined) {
              try {
                content = assignIteration(
                  content,
                  data.assignUnits,
                  data.iteration,
                );
              } catch (error) {
                return send(400, { message: error.message });
              }
            }
            const before = revisionUnits(baseline);
            const after = revisionUnits(content);
            const beforeKeys = new Set(before.map((unit) => unit.key));
            const afterKeys = new Set(after.map((unit) => unit.key));
            const added = after.filter((unit) => !beforeKeys.has(unit.key));
            const deleted = before.filter((unit) => !afterKeys.has(unit.key));
            const changed = added.length > 0 || deleted.length > 0;
            const index = session
              ? records.findIndex(
                  (record) =>
                    record.id === data.editSession && record.pageId === id,
                )
              : -1;
            // 只撤销当前进程本轮创建的记录；绝不按日期或版本覆盖旧历史。
            if (changed) {
              const record = {
                id: data.editSession,
                pageId: id,
                version: data.iteration,
                date: new Intl.DateTimeFormat("sv-SE", {
                  timeZone: "Asia/Shanghai",
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }).format(new Date()),
                content: summarizeRevision(added, deleted),
              };
              if (index < 0) records.push(record);
              else records[index] = record;
            } else if (index >= 0) records.splice(index, 1);
            if (changed || index >= 0) {
              manifest.revisions ??= {};
              manifest.revisions[page.module] = records;
              // 先完整暂存 manifest，再写正文；manifest 替换失败则原子恢复正文。
              const temporary = options.manifestPath + ".tmp";
              await writeFile(
                temporary,
                JSON.stringify(manifest, null, 2) + "\n",
                "utf8",
              );
              try {
                await writeFile(path + ".tmp", content, "utf8");
                await rename(path + ".tmp", path);
                try {
                  await rename(temporary, options.manifestPath);
                } catch (error) {
                  await writeFile(path + ".tmp", current, "utf8");
                  await rename(path + ".tmp", path);
                  throw error;
                }
              } catch (error) {
                // manifest 仍为原文件；清除已暂存内容后让保存队列继续处理重试。
                await unlink(temporary);
                throw error;
              }
            } else if (content !== current) {
              await writeFile(path + ".tmp", content, "utf8");
              await rename(path + ".tmp", path);
            }
            sessions.set(sessionKey, {
              baseline,
              last: content,
              iteration: data.iteration,
            });
            send(200, { version: hash(content), content, revisions: records });
          })
          .catch(() =>
            send(500, { message: "文件写入失败，当前修改尚未保存" }),
          );
        await saves;
      } catch {
        send(500, { message: "无法读取文档文件" });
      }
      return;
    }
    if (pathname.startsWith("/__prd-review/")) {
      const rel = pathname.slice("/__prd-review/".length);
      const files = [
        "index.html",
        "review.css",
        "app.mjs",
        "document.mjs",
        "iterations.mjs",
        "state.mjs",
        "comments.mjs",
        "figures.mjs",
        "attachments.mjs",
        "manifest.json",
        "assets/login-flow.svg",
        "assets/review-architecture.svg",
      ];
      const vendor =
        /^vendor\/[a-zA-Z0-9_./-]+\.m?js$/.test(rel) && !rel.includes("..");
      const upload = /^assets\/uploads\/[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(
        rel,
      );
      const html = /^assets\/html\/[a-f0-9]{64}\.html$/.test(rel);
      if (!files.includes(rel) && !vendor && !upload && !html)
        return send(404, { message: "文件不存在" });
      const types = {
        html: "text/html",
        css: "text/css",
        mjs: "text/javascript",
        json: "application/json",
        svg: "image/svg+xml",
        js: "text/javascript",
        png: "image/png",
        jpg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
      };
      try {
        const path = vendor
          ? resolve(root, "../../node_modules/mermaid/dist", rel.slice(7))
          : upload || html
            ? join(assetsDirectory, rel.slice(7))
            : join(root, rel);
        const data = await readFile(path);
        const type = types[basename(rel).split(".").at(-1)];
        res.writeHead(200, {
          "Content-Type":
            type + (type.startsWith("image/") ? "" : "; charset=utf-8"),
          "Cache-Control": "no-store",
          ...(html
            ? {
                "Content-Security-Policy": htmlPolicy,
                "X-Content-Type-Options": "nosniff",
              }
            : {}),
        });
        res.end(data);
      } catch {
        send(404, { message: "文件不存在" });
      }
      return;
    }
    // 同源代理已有开发页，预览不改变真实页面、登录与业务接口实现。
    const target = proxyRequest(
      {
        hostname: "127.0.0.1",
        port: 3000,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: "127.0.0.1:3000" },
      },
      (upstream) => {
        res.writeHead(upstream.statusCode, upstream.headers);
        upstream.pipe(res);
      },
    );
    target.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end("请先启动本地项目 http://127.0.0.1:3000");
    });
    req.pipe(target);
  });
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) ===
    fileURLToPath(new URL("file://" + process.argv[1]))
) {
  const server = createReviewServer();
  server.listen(4311, "127.0.0.1", () =>
    console.log("PRD预览 http://127.0.0.1:4311/__prd-review/index.html"),
  );
  server.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
