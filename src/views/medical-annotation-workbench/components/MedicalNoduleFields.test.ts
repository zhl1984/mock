import { createApp, h, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { expect, it } from "vitest";
import { i18n } from "@/locales";
import type { MedicalNoduleAttributes } from "../types";
import MedicalNoduleFields from "./MedicalNoduleFields.vue";

it("肺叶平铺且只保留一个选择，影像征象可同时勾选", async () => {
  const attributes = reactive<MedicalNoduleAttributes>({});
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(MedicalNoduleFields, {
        attributes,
        disabled: false,
        onChange: (patch) => Object.assign(attributes, patch),
      }),
  });
  app.use(i18n).use(Antd).mount(container);
  try {
    const radios = [
      ...container.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ];
    expect(
      radios.map((input) => input.closest("label")?.textContent?.trim()),
    ).toEqual(["右肺上叶", "右肺中叶", "右肺下叶", "左肺上叶", "左肺下叶"]);
    expect(radios.every((radio) => !radio.checked)).toBe(true);
    radios[0]!.click();
    await nextTick();
    radios[4]!.click();
    await nextTick();
    expect(radios.filter((radio) => radio.checked)).toEqual([radios[4]]);
    expect(attributes.lungLobe).toBe("leftLower");

    const checks = container.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    checks[0]!.click();
    await nextTick();
    checks[2]!.click();
    await nextTick();
    expect(attributes.imagingSigns).toEqual(["lobulation", "shortSpiculation"]);
  } finally {
    app.unmount();
    container.remove();
  }
});
