import { describe, expect, it } from "vitest";
import { validateDynamicForm } from "@/dynamic-form/validation";
import {
  createFormDebugAnnotation,
  createFormDebugLabel,
  createFormDebugObject,
} from "./formDebugMock";
import { createDemoLabels, createDemoObjects } from "./mock";

describe("全类型属性调试样本", () => {
  it("七种主控件默认可见，0、false、数组和日期时间均通过真实校验", () => {
    const schema = createFormDebugLabel().schema!;
    const values = createFormDebugObject().form;
    expect(new Set(schema.map((field) => field.type))).toEqual(
      new Set([
        "RADIO",
        "MULTI_SELECTION",
        "DROPDOWN",
        "TEXT",
        "NUMBER",
        "DATE",
        "BOOLEAN",
      ]),
    );
    expect(schema.slice(0, 7).every((field) => !field.parent)).toBe(true);
    expect(validateDynamicForm(schema, values)).toEqual({});
    expect(values["103"]).toBe(0);
    expect(values["105"]).toBe(0);
    expect(values["107"]).toBe(false);
    expect(values["102"]).toEqual(["front", "side"]);
    expect(values["106"]).toBe("2026-10-21 09:30:15");
    expect(values["109"]).toBe("");
  });

  it.each([
    ["101", "unknown", "option"],
    ["102", "front", "option"],
    ["102", [], "required"],
    ["102", ["unknown"], "option"],
    ["103", "0", "option"],
    ["104", "", "required"],
    ["105", -1, "min"],
    ["105", 201, "max"],
    ["106", "not-a-date", "type"],
    ["107", "false", "type"],
  ])("字段 %s 的非法值 %j 能被旧校验器定位", (id, value, code) => {
    const schema = createFormDebugLabel().schema!;
    const values = createFormDebugObject().form;
    // 逐个修改单一字段，防止示例看似完整却不能触发对应的调试错误。
    values[String(id)] = value;
    expect(validateDynamicForm(schema, values)).toMatchObject({
      [String(id)]: { code },
    });
  });

  it("不同加载之间的 schema、选项、属性值与标注关联均不共享可变数据", () => {
    const label = createFormDebugLabel();
    const nextLabel = createFormDebugLabel();
    label.schema![0]!.options![0]!.label = "已修改";
    label.attributes[0]!.config.constraint!.options![0]!.label = "兼容修改";
    label.attributes[0]!.toolBindings.push("修改绑定");
    expect(nextLabel.schema![0]!.options![0]!.label).toBe("车辆");
    expect(nextLabel.attributes[0]!.config.constraint!.options![0]!.label).toBe(
      "车辆",
    );
    expect(nextLabel.attributes[0]!.toolBindings).toEqual([]);

    const object = createFormDebugObject();
    const nextObject = createFormDebugObject();
    // 修改嵌套数组，确保第二个对象不会继承第一个对象的编辑。
    const parts = object.form["102"];
    expect(Array.isArray(parts)).toBe(true);
    if (Array.isArray(parts)) parts.push("rear");
    object.annotations.push("another-annotation");
    expect(nextObject.form["102"]).toEqual(["front", "side"]);
    expect(nextObject.annotations).toEqual(["demo-annotation-5"]);

    const annotation = createFormDebugAnnotation();
    annotation.annotation.frameId = 99;
    expect(createFormDebugAnnotation().annotation.frameId).toBe(5);
  });

  it("追加标签、对象与宿主标注使用一致的身份，且原 demo 兼容展示不破坏复杂值", () => {
    const label = createDemoLabels().find((item) => item.labelId === 3)!;
    const object = createDemoObjects().find((item) => item.labelKey === 3)!;
    const annotation = createFormDebugAnnotation();
    expect(object.id).toBe("demo-object-5");
    expect(object.annotations).toEqual([annotation.annotationId]);
    expect(annotation.annotationId).toBe("demo-annotation-5");
    expect(Object.keys(object.form).sort()).toEqual(
      label.schema!.map((field) => field.id).sort(),
    );
    expect(
      label.attributes.find((field) => field.attributeId === 102)?.config,
    ).toMatchObject({ valueType: "JSON", readOnly: true });
    expect(
      label.attributes.find((field) => field.attributeId === 106)?.config,
    ).toMatchObject({ valueType: "TEXT", readOnly: true });
    expect(label.schema!.find((field) => field.id === "108")?.readOnly).toBe(
      true,
    );
    // 条件字段的依赖值必须是有效父选项，隐藏时不新增必填阻塞。
    const conditional = label.schema!.find((field) => field.id === "110")!;
    const parent = label.schema!.find(
      (field) => field.id === conditional.parent,
    )!;
    expect(
      parent.options?.some(
        (option) => option.value === conditional.parentValue,
      ),
    ).toBe(true);
    expect(conditional.required).not.toBe(true);
    expect(
      validateDynamicForm(label.schema!, {
        ...object.form,
        "101": "pedestrian",
      }),
    ).toEqual({});
  });
});
