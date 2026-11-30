import { createApp, h, nextTick, ref, shallowRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type {
  JsonValue,
  LlmMappedObject,
  LlmResultMapping,
} from "@/api/llm-image-project/types";
import LlmResultDetails from "./LlmResultDetails.vue";

const disposers: Array<() => void> = [];
afterEach(() => disposers.splice(0).forEach((dispose) => dispose()));
const mapping: LlmResultMapping = {
  objectsPath: "payload.objects",
  labelPath: "label",
  geometryPath: "bbox",
  attributesPath: "attributes",
  tagsPath: "payload.tags",
  captionPath: "payload.caption",
  geometry: "rectangle",
  coordinateFormat: "xyxy",
  coordinateSpace: "pixels",
};

/** 真实受控JSON和flush模拟顶部保存，不依赖独立修订入口。 */
function mountDetails(canEdit = true, busy = false, selectObject = false) {
  const current = shallowRef<JsonValue>({
    extra: "keep",
    payload: {
      tags: { road: "城区", details: { visible: true }, count: 2 },
      caption: "original",
      objects: [
        {
          label: "car",
          bbox: [10, 20, 40, 60],
          attributes: { color: "黑色" },
          unknown: "keep",
        },
      ],
    },
  });
  const raw = structuredClone(current.value);
  const selectedObject: LlmMappedObject = {
    id: "object-1",
    label: "car",
    bbox: [10, 20, 40, 60],
    geometry: "rectangle",
    score: null,
    attributes: { color: "黑色" },
  };
  const editor = ref<InstanceType<typeof LlmResultDetails>>();
  const dirty = vi.fn();
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(() =>
    h(LlmResultDetails, {
      ref: editor,
      current: current.value,
      raw,
      mapping,
      width: 1000,
      height: 500,
      history: [],
      selectedObject: selectObject ? selectedObject : undefined,
      canEdit,
      busy,
      onDirty: dirty,
      onChange: (value: JsonValue) => {
        current.value = value;
      },
    }),
  );
  app.use(i18n).mount(container);
  disposers.push(() => {
    app.unmount();
    container.remove();
  });
  return { current, raw, container, editor, dirty };
}

/** 通过实际输入事件模拟面板内编辑，再由原保存动作调用flush。 */
function input(container: HTMLElement, selector: string, value: string) {
  const field = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector,
  )!;
  expect(field).not.toBeNull();
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  return field;
}

describe("LLM result details", () => {
  it("标注对象直接显示可编辑内容，无独立修订或追溯入口", () => {
    const { container } = mountDetails();
    expect(container.querySelector('[data-field="caption"]')).not.toBeNull();
    expect(container.querySelector('[data-tag="road"]')).not.toBeNull();
    expect(container.querySelector('[data-action="edit"]')).toBeNull();
    expect(container.querySelector('[data-action="apply"]')).toBeNull();
    expect(container.textContent).not.toContain("原始输出与修改记录");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it("原保存动作合并描述和单个标签，保留类型、未知字段与原始输出", async () => {
    const { current, raw, container, editor, dirty } = mountDetails();
    input(container, '[data-field="caption"]', "人工修订描述");
    input(container, '[data-tag="road"]', "普通道路");
    input(container, '[data-tag="count"]', "3");
    expect(dirty).toHaveBeenCalledTimes(3);
    expect(editor.value!.flush()).toBe(true);
    await nextTick();
    expect(current.value).toMatchObject({
      extra: "keep",
      payload: {
        caption: "人工修订描述",
        tags: { road: "普通道路", count: 3, details: { visible: true } },
      },
    });
    expect(raw).toMatchObject({
      payload: { caption: "original", tags: { road: "城区", count: 2 } },
    });
  });

  it("选中目标直接修改类别与属性，不覆盖几何和未映射字段", async () => {
    const { current, container, editor } = mountDetails(true, false, true);
    input(container, '[data-field="label"]', "traffic_sign");
    input(container, '[data-field="attributes"]', '{"color":"蓝色"}');
    expect(editor.value!.flush()).toBe(true);
    await nextTick();
    expect(current.value).toMatchObject({
      payload: {
        objects: [
          {
            label: "traffic_sign",
            bbox: [10, 20, 40, 60],
            attributes: { color: "蓝色" },
            unknown: "keep",
          },
        ],
      },
    });
  });

  it("非字符串标签的非法JSON保留输入并阻止保存，修正后可继续", async () => {
    const { current, container, editor } = mountDetails();
    const field = input(container, '[data-tag="details"]', '{"broken":');
    expect(editor.value!.flush()).toBe(false);
    await nextTick();
    expect(container.querySelector('[role="alert"]')?.textContent).toBeTruthy();
    expect(field.value).toBe('{"broken":');
    expect(current.value).toMatchObject({
      payload: { tags: { details: { visible: true } } },
    });
    input(container, '[data-tag="details"]', '{"visible":false}');
    expect(editor.value!.flush()).toBe(true);
    await nextTick();
    expect(current.value).toMatchObject({
      payload: { tags: { details: { visible: false } } },
    });
  });

  it.each([
    { canEdit: false, busy: false },
    { canEdit: true, busy: true },
  ])("权限canEdit=$canEdit、busy=$busy时不接受修改", ({ canEdit, busy }) => {
    const { current, raw, container, editor, dirty } = mountDetails(
      canEdit,
      busy,
    );
    const fields = [
      ...container.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input, textarea",
      ),
    ];
    expect(fields.every((field) => field.disabled)).toBe(true);
    expect(editor.value!.flush()).toBe(true);
    expect(current.value).toEqual(raw);
    expect(dirty).not.toHaveBeenCalled();
  });
});
