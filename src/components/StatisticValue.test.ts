import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import StatisticValue from "./StatisticValue.vue";

let cleanup = () => {};
afterEach(() => cleanup());

/** 真实挂载以核对数值与单位拆分后仍保留调用方的完整展示文本。 */
function mountValue(value: string | number, unit?: string) {
  const props = reactive({ value, unit });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({ render: () => h(StatisticValue, { ...props }) });
  app.mount(container);
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  return { container, props };
}

describe("StatisticValue", () => {
  it.each([
    { value: "1,576", units: [] },
    { value: "62.8%", units: ["%"] },
    { value: "1.20万", units: ["万"] },
    { value: "6h 5m", units: ["h ", "m"] },
    { value: "-12.50GB", units: ["GB"] },
    { value: "12样本次/小时", units: ["样本次/小时"] },
    { value: "-", units: [] },
    { value: "初始状态", units: [] },
    { value: "v1.2", units: [] },
  ])("保留 $value 并分离单位", ({ value, units }) => {
    const { container } = mountValue(value);
    expect(container.textContent).toBe(value);
    expect(
      Array.from(
        container.querySelectorAll(".sv-unit"),
        (el) => el.textContent,
      ),
    ).toEqual(units);
  });

  it("支持显式单位及数值更新，零值不丢失", async () => {
    const { container, props } = mountValue("0.0", "TB");
    expect(container.textContent).toBe("0.0TB");
    expect(container.querySelector(".sv-unit")?.textContent).toBe("TB");
    props.value = "26.4";
    props.unit = "GB";
    await nextTick();
    expect(container.textContent).toBe("26.4GB");
    props.value = 0;
    props.unit = undefined;
    await nextTick();
    expect(container.textContent).toBe("0");
    expect(container.querySelector(".sv-unit")).toBeNull();
  });
});
