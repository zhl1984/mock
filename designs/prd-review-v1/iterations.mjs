/** 归属随正文文件交付；指纹不依赖行号，插入、重排和表格对齐不会改变归属。 */
const metadata = /^<!-- page-prd-iterations (.*?) -->\n*/;
const snapshotMarker =
  /^<!-- page-prd-version ([a-zA-Z0-9][a-zA-Z0-9._-]*) -->$/;

/** 每份独立正文有固定且有序的二级目录，代码中的标题不参与校验。 */
export function iterationHeadings(body) {
  const code = requirementUnits(body).filter(({ kind }) => kind === "code");
  const titles = body
    .split("\n")
    .filter(
      (line, index) =>
        line.startsWith("## ") &&
        !code.some(({ start, end }) => start <= index && index < end),
    );
  return (
    titles.join("\n") === "## 一、功能说明\n## 二、交互逻辑\n## 三、规则与限制"
  );
}

/** 同一文件内保存独立正文；代码围栏内的标记只作为示例文本。 */
export function readIterationSnapshots(content) {
  if (!snapshotMarker.test(content.split(/\r?\n/, 1)[0])) return null;
  const snapshots = new Map();
  let version,
    fence,
    lines = [];
  for (const line of content.split(/\r?\n/)) {
    const marker = !fence && line.match(snapshotMarker);
    if (marker) {
      if (version) snapshots.set(version, lines.join("\n").trim());
      version = marker[1];
      if (snapshots.has(version)) throw new Error("PRD迭代版本重复");
      lines = [];
      continue;
    }
    const delimiter = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (delimiter && !fence) fence = delimiter[1];
    else if (
      delimiter &&
      fence &&
      delimiter[1][0] === fence[0] &&
      delimiter[1].length >= fence.length &&
      !delimiter[2].trim()
    )
      fence = undefined;
    lines.push(line);
  }
  snapshots.set(version, lines.join("\n").trim());
  return snapshots;
}

/** 导出、编辑、阅读统一按独立版本取正文；旧文档保留共享模式。 */
export function iterationBody(content, selected) {
  const snapshots = readIterationSnapshots(content);
  return snapshots
    ? (snapshots.get(selected || [...snapshots.keys()].at(-1)) ?? "")
    : readIterations(content).body;
}

/** 只接受完整元数据，损坏时停止处理，避免静默丢失旧归属。 */
export function readIterations(content) {
  const snapshots = readIterationSnapshots(content);
  if (snapshots) {
    const iterations = [...snapshots.keys()];
    return { body: snapshots.get(iterations.at(-1)), iterations, owners: {} };
  }
  const match = content.match(metadata);
  const data = match ? JSON.parse(match[1]) : { iterations: [], owners: {} };
  if (
    !Array.isArray(data.iterations) ||
    !data.iterations.every(
      (v) => typeof v === "string" && v && !v.includes("-->"),
    ) ||
    !data.owners ||
    typeof data.owners !== "object"
  )
    throw new Error("PRD迭代元数据无效");
  const body = match ? content.slice(match[0].length) : content;
  const versions = [...data.iterations];
  const owners = {};
  for (const unit of requirementUnits(body)) {
    const owner = data.owners[unit.key];
    // 失效指纹和未登记版本都视为未归属，统一补入既有需求基线。
    owners[unit.key] = versions.includes(owner) ? owner : "v0.8";
  }
  if (Object.values(owners).includes("v0.8") && !versions.includes("v0.8"))
    versions.unshift("v0.8");
  return { body, iterations: versions, owners };
}

/** 双指纹和长度组合避免普通哈希碰撞；正文重复项通过独立序号区分。 */
function fingerprint(text) {
  // 表格只去列边对齐空格，保留列分隔及英文语义空格；代码缩进原样参与比较。
  const normalized = text.startsWith("```")
    ? text.trimEnd()
    : text.trim().startsWith("|")
      ? text
          .replace(/\*\*/g, "")
          .replace(/~~/g, "")
          .split(/(?<!\\)\|/)
          .map((cell) => cell.trim().replace(/[ \t]+/g, " "))
          .join("|")
      : text
          .replace(/\*\*/g, "")
          .replace(/~~/g, "")
          .replace(/\s+/g, " ")
          .trim();
  let a = 2166136261,
    b = 5381;
  for (const char of normalized) {
    a = Math.imul(a ^ char.charCodeAt(0), 16777619);
    b = Math.imul(b, 33) ^ char.charCodeAt(0);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${normalized.length}`;
}

/** 拆分与轻量渲染器一致的独立需求单位；表头、分隔符和标题不参与突出。 */
export function requirementUnits(body) {
  const lines = body.replace(/\r\n/g, "\n").split("\n"),
    units = [],
    counts = new Map();
  let i = 0;
  while (i < lines.length) {
    if (
      !lines[i].trim() ||
      /^#{1,6} /.test(lines[i]) ||
      /^<!--.*-->$/.test(lines[i])
    ) {
      i++;
      continue;
    }
    if (
      lines[i].trim().startsWith("|") &&
      /^\|[\s:|-]+\|$/.test((lines[i + 1] || "").trim())
    ) {
      i += 2;
      continue;
    }
    const start = i;
    let kind = "paragraph";
    if (lines[i].startsWith("```")) {
      kind = "code";
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) i++;
      if (i < lines.length) i++;
    } else if (/^\s*\|/.test(lines[i])) {
      kind = "row";
      i++;
    } else if (/^(?:[-*] |\d+\. |> )/.test(lines[i])) {
      kind = "item";
      i++;
    } else {
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,6} |[-*] |\d+\. |```|\s*\||> |<!--)/.test(lines[i])
      )
        i++;
    }
    const text = lines.slice(start, i).join("\n");
    // 列表序号只代表布局，重排自动编号不属于业务变更。
    const keyBase = fingerprint(
      text.replace(/^\d+\. /, "").replace(/^[-*] /, ""),
    );
    const count = counts.get(keyBase) || 0;
    counts.set(keyBase, count + 1);
    units.push({ key: `${keyBase}:${count}`, text, start, end: i, kind });
  }
  return units;
}

/** 元数据只有归属，不复制业务正文；版本顺序即创建顺序。 */
function pack(body, iterations, owners) {
  return `<!-- page-prd-iterations ${JSON.stringify({ iterations, owners })} -->\n\n${body}`;
}

/** 对话明确创建版本时调用；已有版本不会因再次编辑而变成最新。 */
export function updateIterations(previous, body, selected) {
  const snapshots = readIterationSnapshots(previous);
  if (snapshots) {
    const normalized = body.trim();
    if (
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(selected) ||
      readIterationSnapshots(
        `<!-- page-prd-version ${selected} -->\n\n${normalized}`,
      ).size !== 1
    )
      throw new Error("PRD正文不能包含迭代边界");
    snapshots.set(selected, normalized);
    return [...snapshots]
      .map(
        ([version, value]) =>
          `<!-- page-prd-version ${version} -->\n\n${value}\n`,
      )
      .join("\n");
  }
  const old = readIterations(previous);
  if (!selected || selected.includes("-->"))
    throw new Error("请先指定需求迭代");
  const versions = old.iterations.includes(selected)
    ? old.iterations
    : [...old.iterations, selected];
  const owners = {};
  const previousUnits = new Map(
    requirementUnits(old.body).map((unit) => [unit.key, unit]),
  );
  for (const unit of requirementUnits(body)) {
    const previous = previousUnits.get(unit.key);
    // 指纹忽略粗体；只有新增粗体格式才表达用户主动调整归属。
    const addedBold =
      previous &&
      (unit.text.match(/\*\*/g) || []).length >
        (previous.text.match(/\*\*/g) || []).length;
    owners[unit.key] = addedBold ? selected : old.owners[unit.key] || selected;
  }
  return pack(body, versions, owners);
}

/** 去除可见迁移标签，不删除需求限制或尚未实现的事实。 */
function cleanLabel(line) {
  return line
    .replace(/\*\*【v\d+(?:\.\d+)+(?:\s*[^】]*)?】\*\*\s*/g, "")
    .replace(/【v\d+(?:\.\d+)+(?:\s*[^】]*)?】\s*/g, "")
    .replace(/[（(]v\d+(?:\.\d+)+\s*(?:新增|调整|要求)?[）)]/g, "")
    .replace(/\*\*(v\d+(?:\.\d+)+)\*\*/g, "$1")
    .replace(/v\d+(?:\.\d+)+\s*/g, "")
    .replace(/[ \t]+$/g, "");
}

/** 初次迁移遵循显式页面/章节/条目范围；未标记内容统一为指定基线。 */
export function migrateIterations(content, baseline = "v0.8", latest = "v0.9") {
  if (metadata.test(content)) return content;
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const wholeNew = lines.some(
    (line) =>
      /^(?:迭代归属|需求迭代|版本归属)[：:]/.test(line) &&
      !line.includes(baseline) &&
      line.includes(latest),
  );
  const cleaned = [],
    origins = [],
    scopes = [];
  for (const line of lines) {
    if (/^(?:迭代归属|需求迭代|版本归属)[：:]/.test(line)) continue;
    const heading = line.match(/^(#{1,6}) /);
    if (heading) {
      while (scopes.length && scopes.at(-1).level >= heading[1].length)
        scopes.pop();
      scopes.push({
        level: heading[1].length,
        version: line.includes(latest)
          ? latest
          : line.includes(baseline)
            ? baseline
            : scopes.at(-1)?.version || (wholeNew ? latest : baseline),
      });
    }
    cleaned.push(cleanLabel(line));
    origins.push(
      line.includes(latest)
        ? latest
        : line.includes(baseline)
          ? baseline
          : scopes.at(-1)?.version || (wholeNew ? latest : baseline),
    );
  }
  const body = cleaned.join("\n").replace(/\n{3,}/g, "\n\n");
  // 用未压缩空行的单位先绑定，再按正文指纹映射，避免清理标签后行号偏移。
  const owners = {};
  for (const unit of requirementUnits(cleaned.join("\n")))
    owners[unit.key] = origins.slice(unit.start, unit.end).includes(latest)
      ? latest
      : baseline;
  const versions = wholeNew ? [latest] : [baseline];
  if (Object.values(owners).includes(latest) && !versions.includes(latest))
    versions.push(latest);
  return pack(body, versions, owners);
}

/** 对渲染节点添加纯样式属性；不注入strong，不污染编辑保存或原生撤销。 */
export function paintIterations(root, content, selected) {
  const data = readIterations(content),
    units = requirementUnits(data.body);
  // Mermaid内部也会生成p标签；只匹配正文单位，不能把图表标签错当新需求。
  root
    .querySelectorAll("[data-prd-iteration]")
    .forEach((node) => node.removeAttribute("data-prd-iteration"));
  const nodes = [
    ...root.querySelectorAll("p,li,blockquote,tbody tr,figure[data-source]"),
  ].filter(
    (node) =>
      !node.closest("figure[data-source]") ||
      node.matches("figure[data-source]"),
  );
  nodes.forEach((node, index) => {
    node.dataset.prdIteration =
      data.owners[units[index]?.key] === selected ? "selected" : "other";
  });
  return units.some((unit) => data.owners[unit.key] === selected);
}

/** 将明确选中的需求单位归入指定迭代；目标不存在时拒绝修改。 */
export function assignIteration(content, keys, selected) {
  const data = readIterations(content);
  if (!selected || selected.includes("-->"))
    throw new Error("请先指定需求迭代");
  const versions = data.iterations.includes(selected)
    ? data.iterations
    : [...data.iterations, selected];
  const owners = { ...data.owners };
  for (const key of keys) {
    // 只允许迁移当前正文实际存在的需求单位，避免静默忽略无效目标。
    if (!Object.prototype.hasOwnProperty.call(owners, key))
      throw new Error("无效的需求单位");
    owners[key] = selected;
  }
  return pack(data.body, versions, owners);
}

/** Markdown不能可靠表达浅色，完整导出时只用粗体突出选中正文。 */
export function exportIterationMarkdown(content, selected) {
  if (readIterationSnapshots(content)) return iterationBody(content, selected);
  const data = readIterations(content);
  const chosen = selected || data.iterations.at(-1);
  const lines = data.body.split("\n");
  for (const unit of requirementUnits(data.body)) {
    if (unit.kind === "code") continue;
    const active = data.owners[unit.key] === chosen;
    for (let i = unit.start; i < unit.end; i++) {
      const line = lines[i].replace(/\*\*/g, "");
      if (!active) {
        lines[i] = line;
        continue;
      }
      if (unit.kind === "row") {
        // 只按未转义的竖线分列，单元格内的\|必须保持为正文。
        const cells = line
          .trim()
          .split(/(?<!\\)\|/)
          .slice(1, -1);
        lines[i] =
          "| " +
          cells
            .map((cell) => (cell.trim() ? "**" + cell.trim() + "**" : ""))
            .join(" | ") +
          " |";
      } else {
        const prefix = line.match(/^(?:[-*] |\d+\. |> )/)?.[0] || "";
        lines[i] = prefix + "**" + line.slice(prefix.length) + "**";
      }
    }
  }
  return lines.join("\n");
}
