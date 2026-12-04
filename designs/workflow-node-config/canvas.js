import { models, nodeTypes, groups, portNames, examples } from "./catalog.js";

/** Mount one canvas so its draft, resources and event handlers stay within its page. */
export function mountNodeCanvas(
  root,
  source,
  { graph, initialExample = "" } = {},
) {
  const $ = (id) => root.getElementById(id);
  const document = root.ownerDocument ?? root;
  const view = document.defaultView;
  const lifecycle = new view.AbortController();
  const { signal } = lifecycle;
  const nodes = new Map();
  let links = [];
  let serial = 0;
  let pending = null;
  let vectorDraft = false;
  const vectorResults = new Map();
  let resources = {};
  let loadingResources = true;
  let simulation = 0;
  const templateLabels = new Map();
  const rows = (key) => resources[key]?.value ?? [];
  const options = (records, id = "id", label = "name") =>
    records.map((item) => [String(item[id]), item[label]]);
  const modelRows = () => resources.models?.value?.rows ?? [];
  const chosenModel = (node) =>
    modelRows().find(({ id }) => id === node.params.model);

  /** Refresh the dropdowns without resetting edited nodes or existing links. */
  async function refreshResources() {
    loadingResources = true;
    $("refresh-resources").disabled = true;
    $("resources-status").textContent = "正在读取项目资源";
    try {
      const loaded = await source.load();
      if (signal.aborted) return;
      resources = loaded;
      templateLabels.clear();
      for (const node of nodes.values()) {
        if (node.type === "model" && node.params.model === undefined) {
          const match = modelRows().find(
            ({ profile, enabled }) =>
              profile && profile === node.params.profile && enabled,
          );
          if (match) node.params.model = match.id;
        }
      }
      simulation++;
      vectorResults.clear();
      $("resources-status").textContent = !resources.session
        ? "请先登录本地项目"
        : Object.values(resources).some(
              (item) => item?.error || item?.value?.partial,
            )
          ? "部分资源读取失败"
          : "已读取项目资源";
    } catch (error) {
      if (!signal.aborted) {
        $("resources-status").textContent = "项目资源读取失败";
        note(error instanceof Error ? error.message : "读取失败");
      }
    } finally {
      if (!signal.aborted) {
        loadingResources = false;
        $("refresh-resources").disabled = false;
        render();
        if ($("interface-picker").open) renderInterfaces();
      }
    }
  }

  function el(tag, props = {}, ...children) {
    const element = document.createElement(tag);
    Object.assign(element, props);
    element.append(...children);
    return element;
  }
  const name = (key) => portNames[key] ?? key;
  const selectedApi = (node) =>
    node.type === "service" &&
    resources.interfaces?.find(({ id }) => id === node.params["接口"]);
  const title = (node) => selectedApi(node)?.name ?? nodeTypes[node.type].title;
  const select = (items, value, onChange) => {
    const control = el(
      "select",
      {},
      ...items.map((item) => {
        const [id, label] = Array.isArray(item) ? item : [item, item];
        return el("option", { value: id, textContent: label });
      }),
    );
    control.value = value;
    control.onchange = () => onChange(control.value);
    return control;
  };
  const section = (label, children) =>
    el(
      "details",
      { open: true },
      el("summary", { textContent: label }),
      ...children,
    );
  const field = (label, control) =>
    el("label", { className: "parameter" }, label, control);
  const note = (s) => {
    $("status").textContent = s;
  };

  /** Resolve fields from the chosen capability and preserve disconnected bindings across swaps. */
  function schema(node) {
    const spec = nodeTypes[node.type];
    if (node.type === "model") {
      const selected = chosenModel(node);
      return selected
        ? (models[selected.profile] ?? {
            in: { value: "业务产物" },
            out: { raw: "原始响应" },
          })
        : (models[node.params.profile] ?? {});
    }
    if (node.type === "dataset") {
      const direct = node.params["素材形态"] !== "多视角";
      return { ...spec, out: direct ? spec.out : { samples: "样本清单" } };
    }
    return spec;
  }

  function makeNode(type, x, y, params = {}) {
    let id;
    do {
      id = String(++serial);
    } while (nodes.has(id));
    const node = {
      id,
      type,
      x,
      y,
      params: { ...params },
      sources: {},
      literals: {},
      resources: {},
    };
    if (type === "model" && node.params.profile) {
      const match = modelRows().find(
        ({ profile, enabled }) => profile === node.params.profile && enabled,
      );
      if (match) node.params.model = match.id;
    }
    nodes.set(id, node);
    return node;
  }

  /** Take a plain snapshot for the existing workflow save action. */
  function getGraph() {
    return {
      editor: "node-config",
      nodes: [...nodes.values()].map(
        ({ id, type, x, y, params, sources, literals, resources }) => {
          const { 指定数据集: datasets, ...fields } = params;
          return {
            id,
            type,
            x,
            y,
            params: fields,
            bindings: {
              sources: { ...sources },
              literals: { ...literals },
              resources: { ...resources },
              ...(datasets && { datasets: [...datasets] }),
            },
          };
        },
      ),
      links: links.map(({ from, output, to, input }) => ({
        from,
        output,
        to,
        input,
      })),
    };
  }

  /** Restore a saved draft without reseeding example defaults or remapping its IDs. */
  function restore(saved) {
    for (const { id, type, x, y, params, bindings } of saved.nodes) {
      if (!Object.hasOwn(nodeTypes, type)) continue;
      nodes.set(id, {
        id,
        type,
        x,
        y,
        params: {
          ...params,
          ...(bindings?.datasets && { 指定数据集: [...bindings.datasets] }),
        },
        sources: { ...bindings?.sources },
        literals: { ...bindings?.literals },
        resources: { ...bindings?.resources },
      });
    }
    links = saved.links
      .filter(({ from, to }) => nodes.has(from) && nodes.has(to))
      .map((link) => ({ ...link }));
    note("已载入工作流");
    render();
  }

  function load(key) {
    nodes.clear();
    links = [];
    pending = null;
    vectorResults.clear();
    simulation++;
    const example = examples[key];
    if (example) {
      const list = example.nodes.map((args) => makeNode(...args));
      links = example.links.map(([from, output, to, input]) => ({
        from: list[from].id,
        output,
        to: list[to].id,
        input,
        fromType: schema(list[from]).out[output],
        toType: schema(list[to]).in[input],
      }));
    }
    $("preset").value = key;
    $("viewport").scrollTo(0, 0);
    note(example?.name ?? "空白画布");
    render();
  }

  function incoming(id, key) {
    return links.find((link) => link.to === id && link.input === key);
  }

  /** Follow active bindings so edits to filters and connections change the preview. */
  function producer(node, input, type, output) {
    const link = incoming(node.id, input);
    const source = link && nodes.get(link.from);
    return source?.type === type &&
      link.output === output &&
      !linkProblems(link)
      ? source
      : undefined;
  }

  /** Match stable directory IDs and report rows with insufficient metadata separately. */
  function vectorScope(dataset) {
    const media = producer(dataset, "media", "media", "media")?.params;
    const scene = producer(dataset, "scene", "scene", "scene");
    const sceneId = scene?.params["场景"];
    const format = media?.["素材格式"];
    const dataType = media?.["数据类型"];
    const selected = dataset.params["指定数据集"] ?? [];
    const type = rows("types").find(({ value }) => value === dataType);
    const codes = new Set(
      type
        ? [type.value, ...(type.codes ?? [])].map((value) =>
            value.toLowerCase(),
          )
        : [],
    );
    const matches = [];
    let unknown = 0;
    if (
      (media && !type) ||
      (scene && !rows("scenes").some(({ id }) => String(id) === sceneId))
    )
      return { matches, unknown, unconfigured: true };
    for (const row of resources.datasets?.value?.entries ?? []) {
      if (
        dataset.params["读取范围"] === "指定数据集" &&
        !selected.includes(String(row.id))
      )
        continue;
      if (codes.size && !codes.has(row.type.toLowerCase())) continue;
      if (
        (format && row.format && row.format !== format) ||
        (sceneId &&
          row.sceneIds &&
          !row.sceneIds.some((id) => String(id) === sceneId))
      )
        continue;
      if ((format && !row.format) || (sceneId && !row.sceneIds)) unknown++;
      else matches.push(row);
    }
    return { matches, unknown };
  }

  /** Simulate only the visible manual → dataset → vector → writeback path. */
  async function simulateVectors(trigger) {
    const run = ++simulation;
    const outputs = [...nodes.values()].filter(
      (node) =>
        node.type === "output" &&
        (node.params["去向"] ?? "回写来源数据集") === "回写来源数据集",
    );
    let written = 0;
    let foundPath = false;
    let failed = 0;
    vectorResults.clear();
    for (const output of outputs) {
      const model = producer(output, "value", "model", "vectors");
      const dataset = model && producer(model, "images", "dataset", "images");
      if (
        !dataset ||
        !chosenModel(model)?.enabled ||
        producer(dataset, "start", "manual", "start") !== trigger ||
        model.params["调用时机"] === "工作台工具事件"
      )
        continue;
      foundPath = true;
      const records = new Map();
      const { matches } = vectorScope(dataset);
      note("正在读取匹配数据集的首批样本");
      const samples = await Promise.allSettled(
        matches.map(({ id }) => source.samples(id)),
      );
      if (signal.aborted || simulation !== run) return;
      samples.forEach((result, batch) => {
        const { id: datasetId, name } = matches[batch];
        if (result.status === "rejected") {
          failed++;
          return;
        }
        for (const sample of result.value.list) {
          if (!sample.imagePath) continue;
          const sampleId = String(sample.id);
          const value = (sample.id + datasetId) % 100;
          const vector = [value / 100, (value + 5) / 100, (value + 18) / 100];
          records.set(datasetId + "/" + sampleId, {
            datasetId,
            sampleId,
            imageUrl: sample.name || sampleId,
            name,
            vector,
          });
        }
      });
      written += records.size;
      vectorResults.set(output.id, [...records.values()]);
    }
    note(
      !foundPath
        ? "请连接手动触发、读取数据集、已启用的向量模型及写回节点"
        : "模拟写回 " +
            written +
            " 张图片" +
            (failed ? " · " + failed + " 个数据集样本读取失败" : ""),
    );
    render();
  }
  function linkProblems(link) {
    const from = nodes.get(link.from),
      to = nodes.get(link.to);
    const output = schema(from).out?.[link.output];
    const input = schema(to).in?.[link.input];
    if (!output) return "上游已不再输出此字段";
    if (!input) return "当前节点已不再接收此字段";
    if ((to.sources[link.input] ?? "wire") !== "wire")
      return "此输入已切换来源";
    if (input !== "业务产物" && input !== output) return "字段类型不匹配";
    return "";
  }

  function confirmLink({ title: heading, body, action }, apply) {
    const dialog = $("edge");
    $("edge-title").textContent = heading;
    $("edge-desc").textContent = body;
    $("edge-apply").textContent = action;
    dialog.returnValue = "";
    dialog.onclose = () => {
      if (dialog.returnValue === "apply") apply();
    };
    dialog.showModal();
  }

  function describe(link) {
    return (
      title(nodes.get(link.from)) +
      " · " +
      name(link.output) +
      " → " +
      title(nodes.get(link.to)) +
      " · " +
      name(link.input)
    );
  }

  function inspect(link) {
    confirmLink(
      {
        title: "连线详情",
        body:
          describe(link) +
          (linkProblems(link) ? "；" + linkProblems(link) : ""),
        action: "断开",
      },
      () => {
        links = links.filter((item) => item !== link);
        simulation++;
        vectorResults.clear();
        note("已断开：" + describe(link));
        render();
      },
    );
  }

  function connect(node, input) {
    if (!pending) {
      const link = incoming(node.id, input);
      if (link) inspect(link);
      else note(title(node) + " · " + name(input) + "：未连接");
      return;
    }
    const from = nodes.get(pending.from);
    const fromType = schema(from).out?.[pending.output];
    const toType = schema(node).in?.[input];
    if (
      from === node ||
      !toType ||
      (toType !== "业务产物" && fromType !== toType)
    ) {
      note(
        "无法连接：" +
          (from === node
            ? "请选择其他节点"
            : "此输入需要「" +
              (toType ?? "当前模型的输入字段") +
              "」，选中的是「" +
              fromType +
              "」"),
      );
      return;
    }
    const old = incoming(node.id, input);
    const next = { ...pending, to: node.id, input, fromType, toType };
    const apply = () => {
      links = links.filter((link) => link !== old);
      links.push(next);
      simulation++;
      vectorResults.clear();
      node.sources[input] = "wire";
      pending = null;
      note(describe(next));
      render();
    };
    if (old || (node.sources[input] ?? "wire") !== "wire") {
      confirmLink(
        {
          title: "替换输入来源",
          body:
            "当前：" +
            (old && !linkProblems(old)
              ? describe(old)
              : node.sources[input] === "resource"
                ? "指定资源"
                : node.sources[input] === "literal"
                  ? "手动输入"
                  : "原连接") +
            "。新来源：" +
            describe(next),
          action: "替换",
        },
        apply,
      );
    } else apply();
  }

  function sourceControl(node, key, type) {
    const source = node.sources[key] ?? "wire";
    const hasResource = ["提示词", "标签模板"].includes(type);
    const canType = ["提示词", "查询文本"].includes(type);
    const controls = [];
    if (hasResource || canType) {
      const items = [["wire", "来自连线"]];
      if (hasResource) items.push(["resource", "选择资源"]);
      if (canType) items.push(["literal", "手动输入"]);
      controls.push(
        field(
          name(key) + "来源",
          select(items, source, (value) => {
            node.sources[key] = value;
            render();
          }),
        ),
      );
    }
    if (source === "literal") {
      const control = el("textarea", {
        rows: 2,
        value: node.literals[key] ?? "",
      });
      control.oninput = () => {
        node.literals[key] = control.value;
      };
      controls.push(field("正文", control));
    }
    if (source === "resource") {
      const ids =
        type === "提示词"
          ? options(rows("prompts"))
          : type === "标签模板"
            ? options(rows("labels"), "id", "name")
            : [];
      const value = node.resources[key] ?? "";
      const directory = type === "提示词" ? "prompts" : "labels";
      controls.push(
        field(
          "资源",
          select(
            [["", directoryStatus(directory, ids, value, "请选择")], ...ids],
            value,
            (id) => {
              node.resources[key] = id;
              render();
            },
          ),
        ),
      );
      const template =
        type === "提示词" && rows("prompts").find(({ id }) => id === value);
      if (template)
        controls.push(
          el("p", { className: "hint", textContent: template.prompt }),
        );
    }
    return controls;
  }

  function port(node, key, type, direction, inactive = false) {
    const isInput = direction === "input";
    const linked = isInput
      ? [incoming(node.id, key)].filter(Boolean)
      : links.filter((link) => link.from === node.id && link.output === key);
    const active =
      !isInput && pending?.from === node.id && pending.output === key;
    const canConnect =
      isInput &&
      !inactive &&
      pending &&
      pending.from !== node.id &&
      (type === "业务产物" ||
        schema(nodes.get(pending.from)).out?.[pending.output] === type);
    const socket = el("button", {
      type: "button",
      className:
        "socket" +
        (active ? " pending" : canConnect ? " available" : "") +
        (inactive || linked.some(linkProblems) ? " conflict" : ""),
      title: (isInput ? "输入：" : "输出：") + name(key),
      ariaLabel:
        title(node) + " " + (isInput ? "输入" : "输出") + " " + name(key),
    });
    socket.dataset.socket = [node.id, direction, key].join("-");
    socket.onclick = () => {
      if (isInput) connect(node, key);
      else if (inactive) {
        if (linked[0]) inspect(linked[0]);
      } else {
        pending = active ? null : { from: node.id, output: key };
        note(
          pending ? "已选择 " + title(node) + " · " + name(key) : "已取消连线",
        );
        render();
      }
    };
    const row = el(
      "div",
      { className: "port " + direction },
      socket,
      el(
        "div",
        {},
        el("span", { className: "port-title", textContent: name(key) }),
        el("span", { className: "field-type", textContent: type }),
      ),
    );
    if (isInput && !inactive) row.append(...sourceControl(node, key, type));
    if (vectorDraft && !inactive && (key === "images" || key === "vectors")) {
      row.append(
        el("p", {
          className: "hint",
          textContent:
            key === "images"
              ? "逐张传递：datasetId · sampleId · imageUrl"
              : "逐张返回：datasetId · sampleId · vector[]",
        }),
      );
    }
    if (!linked.length && isInput && (node.sources[key] ?? "wire") === "wire")
      row.append(el("p", { className: "hint", textContent: "未连接" }));
    linked.forEach((link) => {
      const other = isInput ? nodes.get(link.from) : nodes.get(link.to);
      const problem = linkProblems(link);
      const button = el("button", {
        type: "button",
        className: "edge-summary" + (problem ? " warning" : ""),
        textContent:
          (isInput ? "来自 " : "去往 ") +
          title(other) +
          " · " +
          name(isInput ? link.output : link.input) +
          (problem ? " · " + problem : ""),
      });
      button.onclick = () => inspect(link);
      row.append(button);
    });
    return row;
  }

  function directoryStatus(source, items, value, placeholder) {
    if (loadingResources) return "正在读取…";
    const error = resources[source]?.error;
    if (error)
      return error === "请先登录本地项目" ? "登录后可读取" : "读取失败";
    if (items.length || value) return placeholder;
    return "暂无可选数据";
  }

  function parameter(node, key, preset) {
    const change = (value) => {
      node.params[key] = value;
      vectorResults.clear();
      simulation++;
      if (key === "model")
        node.params.profile = chosenModel(node)?.profile || "";
      if (key === "数据类型") node.params["素材格式"] = "";
      if (key === "设计器") node.params["模型工具"] = "";
      if (
        preset.items ||
        ["读取范围", "素材形态", "去向"].includes(key) ||
        vectorDraft
      ) {
        if (pending?.from === node.id) pending = null;
        render();
      }
    };
    if (preset.multi) {
      const values = node.params[key] ?? [];
      const list = el(
        "fieldset",
        { className: "parameter choices" },
        el("legend", { textContent: key }),
      );
      for (const [id, text] of preset.multi) {
        const input = el("input", {
          type: "checkbox",
          checked: values.includes(id),
        });
        input.onchange = () => {
          const selected = new Set(node.params[key] ?? []);
          if (input.checked) selected.add(id);
          else selected.delete(id);
          change([...selected]);
        };
        list.append(el("label", {}, input, text));
      }
      if (!preset.multi.length)
        list.append(directoryStatus("datasets", [], "", "请选择"));
      return list;
    }
    if (preset.items) {
      const value = String(node.params[key] ?? "");
      const items = [...preset.items];
      if (value && !items.some(([id]) => id === value))
        items.unshift([value, value + " · 不在当前列表"]);
      const placeholder = directoryStatus(
        preset.source,
        items,
        value,
        preset.placeholder ?? "请选择",
      );
      return field(
        key === "model" ? "选择模型" : key,
        select([["", placeholder], ...items], value, change),
      );
    }
    if (Array.isArray(preset))
      return field(
        key === "model" ? "选择模型" : key,
        select(preset, node.params[key] ?? preset[0], change),
      );
    const numeric = typeof preset === "number";
    const control = el("input", {
      type: numeric ? "number" : "text",
      value: node.params[key] ?? preset,
    });
    if (numeric) control.step = Number.isInteger(preset) ? "1" : "0.01";
    control.onchange = () => {
      if (!numeric || Number.isFinite(control.valueAsNumber))
        change(numeric ? control.valueAsNumber : control.value);
    };
    return field(key, control);
  }

  /** Bind resource fields to their original directories and keep execution settings editable. */
  function config(node, active) {
    let fields = active.cfg ?? {};
    const directory = (key, items, placeholder) => ({
      source: key,
      items,
      placeholder,
    });
    const designer = rows("designers").find(
      ({ designerId }) => String(designerId) === node.params["设计器"],
    );
    if (node.type === "model")
      fields = {
        model: directory(
          "models",
          modelRows().map(({ id, name, version, enabled }) => [
            id,
            name +
              (version ? " · " + version : "") +
              (enabled ? "" : " · 已停用"),
          ]),
        ),
        调用时机: ["按上游数据执行", "工作台工具事件"],
        ...fields,
      };
    if (node.type === "scene")
      fields = { 场景: directory("scenes", options(rows("scenes"))) };
    if (node.type === "prompt")
      fields = {
        提示词模板: directory(
          "prompts",
          rows("prompts").map(({ id, name }) => [id, id + " · " + name]),
        ),
      };
    if (node.type === "labels")
      fields = { 标签模板: directory("labels", options(rows("labels"))) };
    if (node.type === "media") {
      const type = rows("types").find(
        ({ value }) => value === node.params["数据类型"],
      );
      fields = {
        数据类型: directory(
          "types",
          rows("types").map(({ value, label }) => [
            value,
            label || source.typeLabel(value),
          ]),
        ),
        素材格式: directory(
          "types",
          (type?.formats ?? []).map((value) => [
            value,
            source.formatLabel(value),
          ]),
          "全部格式",
        ),
      };
    }
    if (node.type === "project")
      fields = {
        项目类型: directory(
          "",
          options(resources.projectTypes ?? [], "value", "label"),
        ),
      };
    if (node.type === "service")
      fields = {
        接口: directory(
          "",
          (resources.interfaces ?? []).map(({ id, name }) => [
            id,
            name + " · " + id,
          ]),
        ),
        ...fields,
      };
    if (node.type === "workbench" || node.type === "review")
      fields = {
        设计器: directory(
          "designers",
          options(rows("designers"), "designerId", "designerName"),
        ),
        ...fields,
        ...(node.type === "review"
          ? { 质检方案: directory("quality", options(rows("quality"))) }
          : {
              模型工具: directory(
                "designers",
                options(
                  (designer?.tools ?? []).filter(
                    ({ status }) => status === "ENABLED",
                  ),
                  "toolId",
                  "toolName",
                ),
                "不启用",
              ),
            }),
      };
    if (node.type === "mapping") {
      const templateId =
        producer(node, "labels", "labels", "labels")?.params["标签模板"] ||
        node.resources.labels;
      const entry = templateLabels.get(templateId);
      if (
        templateId &&
        !entry &&
        rows("labels").some(({ id }) => id === templateId)
      ) {
        const state = { items: [] };
        templateLabels.set(templateId, state);
        source
          .labels(templateId)
          .then(
            (items) => {
              state.items = options(items);
            },
            () => {
              state.error = true;
            },
          )
          .finally(() => {
            if (!signal.aborted) render();
          });
      }
      fields = {
        ...fields,
        目标标签: directory(
          "labels",
          entry?.items ?? [],
          entry?.error ? "读取失败" : "请选择",
        ),
      };
    }
    if (node.type === "dataset") {
      fields = { ...fields, 素材形态: ["单图", "多视角"] };
      if (node.params["读取范围"] === "指定数据集")
        fields["指定数据集"] = {
          multi: options(resources.datasets?.value?.entries ?? []),
        };
    }
    if (
      vectorDraft &&
      node.type === "output" &&
      (node.params["去向"] ?? "回写来源数据集") === "回写来源数据集"
    ) {
      fields = { 去向: fields["去向"] };
    }
    const controls = Object.entries(fields).map(([key, value]) =>
      parameter(node, key, value),
    );
    const api = selectedApi(node);
    if (api)
      controls.unshift(
        el("p", { className: "hint api-signature", textContent: api.id }),
      );
    if (node.type === "prompt") {
      const template = rows("prompts").find(
        ({ id }) => id === node.params["提示词模板"],
      );
      if (template)
        controls.push(
          el("p", { className: "hint", textContent: template.prompt }),
        );
    }
    if (vectorDraft && node.type === "manual") {
      const start = el("button", {
        type: "button",
        className: "accent",
        textContent: "模拟启动",
      });
      start.onclick = () => simulateVectors(node);
      controls.push(start);
    }
    if (vectorDraft && node.type === "dataset") {
      const { matches, unknown, unconfigured } = vectorScope(node);
      controls.push(
        el("p", {
          textContent:
            "匹配范围 · " +
            matches.length +
            " 个数据集 / " +
            matches.reduce((sum, dataset) => sum + dataset.count, 0) +
            " 个样本",
        }),
      );
      if (unconfigured || unknown)
        controls.push(
          el("p", {
            className: "hint",
            textContent: unconfigured
              ? "请先配置上游数据条件"
              : unknown + " 个数据集缺少格式或场景信息",
          }),
        );
      if (matches.length)
        controls.push(
          el(
            "details",
            { open: matches.length <= 4 },
            el("summary", { textContent: "命中数据集" }),
            ...matches.map(({ id, name, count }) =>
              el("p", {
                className: "hint",
                textContent: name + " · " + id + " · " + count + " 个样本",
              }),
            ),
          ),
        );
    }
    if (
      vectorDraft &&
      node.type === "output" &&
      (node.params["去向"] ?? "回写来源数据集") === "回写来源数据集"
    ) {
      controls.push(
        el("p", {
          className: "hint",
          textContent: "定位样本：datasetId + sampleId",
        }),
        el("p", {
          className: "hint",
          textContent: "写入字段：vector · 已有值更新",
        }),
      );
      const records = vectorResults.get(node.id);
      if (records)
        controls.push(
          el(
            "details",
            { open: true },
            el("summary", {
              textContent: "模拟写回 · " + records.length + " 张",
            }),
            ...records.map(({ name, datasetId, sampleId, imageUrl, vector }) =>
              el(
                "p",
                { className: "sample-record" },
                el("strong", { textContent: imageUrl }),
                el("span", {
                  textContent: name + " · " + datasetId + " / " + sampleId,
                }),
                el("code", { textContent: "[" + vector.join(", ") + "]" }),
              ),
            ),
          ),
        );
    }
    return controls;
  }

  function drawCard(node) {
    const card = el("article", { className: "card" });
    card.style.setProperty(
      "--head",
      groups[selectedApi(node)?.category] ?? groups[nodeTypes[node.type].group],
    );
    card.style.left = node.x + "px";
    card.style.top = node.y + "px";
    const remove = el("button", {
      type: "button",
      textContent: "×",
      title: "删除节点",
      ariaLabel: "删除 " + title(node),
    });
    remove.onclick = () => {
      nodes.delete(node.id);
      links = links.filter(
        (link) => link.from !== node.id && link.to !== node.id,
      );
      simulation++;
      vectorResults.clear();
      if (pending?.from === node.id) pending = null;
      note("已移除 " + title(node));
      render();
    };
    const header = el(
      "header",
      {},
      el("strong", { textContent: title(node) + " · " + node.id }),
      remove,
    );
    header.onpointerdown = (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      header.setPointerCapture(event.pointerId);
      const { clientX, clientY } = event;
      const { x, y } = node;
      header.onpointermove = (move) => {
        node.x = Math.max(20, x + move.clientX - clientX);
        node.y = Math.max(20, y + move.clientY - clientY);
        card.style.left = node.x + "px";
        card.style.top = node.y + "px";
        layout();
      };
      header.onlostpointercapture = () => {
        header.onpointermove = null;
      };
    };
    const active = schema(node);
    const inputs = Object.entries(active.in ?? {}).map(([key, type]) =>
      port(node, key, type, "input"),
    );
    const outputs = Object.entries(active.out ?? {}).map(([key, type]) =>
      port(node, key, type, "output"),
    );
    for (const link of links) {
      if (link.to === node.id && !active.in?.[link.input])
        inputs.push(
          port(node, link.input, link.toType ?? "原输入", "input", true),
        );
      if (
        link.from === node.id &&
        !active.out?.[link.output] &&
        !outputs.some(
          (row) =>
            row.firstChild.dataset.socket ===
            [node.id, "output", link.output].join("-"),
        )
      )
        outputs.push(
          port(node, link.output, link.fromType ?? "原输出", "output", true),
        );
    }
    const controls = config(node, active);
    const body = el("div", { className: "node-body" });
    if (inputs.length) body.append(section("输入", inputs));
    if (controls.length) body.append(section("配置", controls));
    if (outputs.length) body.append(section("输出", outputs));
    card.append(header, body);
    return card;
  }

  /** Reposition SVG paths against measured port positions when cards move or fold. */
  function layout() {
    const board = $("board"),
      cards = $("cards"),
      edges = $("edges");
    board.style.width =
      Math.max(0, ...Array.from(nodes.values(), (n) => n.x + 290)) + "px";
    board.style.height =
      Math.max(
        0,
        ...Array.from(
          cards.children,
          (card) => card.offsetTop + card.offsetHeight + 35,
        ),
      ) + "px";
    const b = board.getBoundingClientRect();
    const positions = new Map(
      Array.from(cards.querySelectorAll(".socket"), (item) => [
        item.dataset.socket,
        item,
      ]),
    );
    const paths = [];
    for (const link of links) {
      const from = positions.get([link.from, "output", link.output].join("-"));
      const to = positions.get([link.to, "input", link.input].join("-"));
      if (!from || !to) continue;
      const locate = (socket) => {
        const r = (
          socket.getClientRects().length
            ? socket
            : socket.closest("details").querySelector("summary")
        ).getBoundingClientRect();
        return [r.x - b.x + r.width / 2, r.y - b.y + r.height / 2];
      };
      const [x, y] = locate(from),
        [u, v] = locate(to);
      const bend = Math.max(44, Math.abs(u - x) * 0.5);
      const d =
        "M " +
        x +
        " " +
        y +
        " C " +
        (x + bend) +
        " " +
        y +
        " " +
        (u - bend) +
        " " +
        v +
        " " +
        u +
        " " +
        v;
      const path = (className) => {
        const p = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        p.setAttribute("d", d);
        p.setAttribute("class", className);
        return p;
      };
      const target = path("wire-target");
      target.setAttribute("aria-hidden", "true");
      target.onclick = () => inspect(link);
      paths.push(target, path("wire" + (linkProblems(link) ? " invalid" : "")));
    }
    edges.replaceChildren(...paths);
  }

  function render() {
    // Vector hints and simulation follow the current graph, including saved drafts.
    vectorDraft = [...nodes.values()].some(
      (node) => node.type === "model" && node.params.profile === "vector",
    );
    $("cards").replaceChildren(...Array.from(nodes.values(), drawCard));
    $("cancel").hidden = !pending;
    layout();
  }

  /** Drop a node in the visible column without overlapping its existing cards. */
  function addNode(type, params) {
    const viewport = $("viewport");
    const x = viewport.scrollLeft + 28;
    const y = Math.max(
      viewport.scrollTop + 28,
      ...Array.from($("cards").children)
        .filter((card) => Math.abs(card.offsetLeft - x) < 280)
        .map((card) => card.offsetTop + card.offsetHeight + 28),
    );
    const node = makeNode(type, x, y, params);
    note("已添加 " + title(node));
    render();
    viewport.scrollTo({ top: y - 24 });
  }

  /** Use the same catalog as the formal canvas and bind the chosen signature immediately. */
  function renderInterfaces() {
    const terms = $("interface-query").value.trim().toLowerCase().split(/\s+/);
    const grouped = new Map();
    for (const api of resources.interfaces ?? []) {
      const text = [api.name, api.id, api.module].join(" ").toLowerCase();
      if (!terms.every((term) => text.includes(term))) continue;
      if (!grouped.has(api.category)) grouped.set(api.category, []);
      const button = el(
        "button",
        { type: "button" },
        el("strong", { textContent: api.name }),
        el("span", { className: "hint", textContent: api.id }),
      );
      button.onclick = () => {
        $("interface-picker").close();
        addNode("service", { 接口: api.id });
      };
      grouped.get(api.category).push(button);
    }
    const sections = Array.from(grouped, ([group, buttons]) =>
      section(group, buttons),
    );
    $("interface-results").replaceChildren(
      ...(sections.length
        ? sections
        : [
            el("p", {
              className: "hint",
              textContent: loadingResources
                ? "正在读取接口目录"
                : resources.interfaces
                  ? "没有匹配的接口"
                  : "接口目录读取失败",
            }),
          ]),
    );
  }

  const library = $("library");
  for (const group of Object.keys(groups)) {
    const buttons = Object.entries(nodeTypes)
      .filter(([, spec]) => spec.group === group)
      .map(([type, spec]) => {
        const button = el("button", {
          type: "button",
          textContent: spec.title,
        });
        button.onclick = () => addNode(type);
        return button;
      });
    library.append(section(group, buttons));
  }
  $("preset").append(
    el("option", { value: "", textContent: "空白画布" }),
    ...Object.entries(examples).map(([id, data]) =>
      el("option", { value: id, textContent: data.name }),
    ),
  );
  $("preset").onchange = () => load($("preset").value);
  $("clear").onclick = () => load("");
  $("locate").onclick = () => $("viewport").scrollTo(0, 0);
  $("open-interfaces").onclick = () => {
    $("interface-query").value = "";
    $("interface-picker").showModal();
    renderInterfaces();
  };
  $("interface-query").oninput = renderInterfaces;
  $("cancel").onclick = () => {
    pending = null;
    note("已取消连线");
    render();
  };
  $("refresh-resources").onclick = refreshResources;
  $("cards").addEventListener("toggle", layout, { capture: true, signal });
  view.addEventListener("resize", layout, { signal });
  root.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && pending && !$("edge").open) $("cancel").click();
    },
    { signal },
  );
  if (graph?.nodes.length || graph?.links.length) restore(graph);
  else load(initialExample);
  void refreshResources();

  return { getGraph, dispose: () => lifecycle.abort() };
}
